import { and, desc, eq, gte, inArray, lte, type SQL } from 'drizzle-orm';
import type { OrderEntity } from '@/core/entities/order.entity';
import { CustomerNotFoundError } from '@/core/errors/customer.errors';
import {
  OrderCustomerNotActiveError,
  OrderCustomerOverdueError,
  OrderEmptyError,
  OrderNotEditableError,
  OrderNotFoundError,
  OrderProductUnavailableError,
} from '@/core/errors/order.errors';
import type { IOrderRepositoryPort } from '@/core/ports/order.repository.port';
import type { ActorContext } from '@/core/ports/visit.repository.port';
import type {
  CreateOrderInput,
  CreateOrderLineInput,
  OrderFilter,
  UpdateOrderInput,
} from '@/core/types/order.types';
import { priceOrder } from '@/core/value-objects/order-pricing';
import {
  buildSchedule,
  fromCents,
  overdueAmountOf,
  toCents,
} from '@/core/value-objects/payment-schedule';
import type { PaymentPlanType } from '@/core/types/collection.types';
import type {
  CreateOrderRequestDto,
  UpdateOrderRequestDto,
} from '@/infrastructure/api/dto/order.dto';
import { toDateKey, toZonedIsoString, zonedInstant } from '@/shared/utils/date';
import { collectionDates } from '@/core/value-objects/collection-calendar';
import { CatalogRowMapper } from '../mappers/catalog-row.mapper';
import { readCollectionsSettings } from '../collections-settings.store';
import { CustomerRowMapper } from '../mappers/customer-row.mapper';
import { OrderRowMapper, type OrderItemRow, type OrderRow } from '../mappers/order-row.mapper';
import {
  buildIdempotencyKey,
  compactPayload,
  enqueueOperation,
  type DbExecutor,
} from '../outbox-writer';
import {
  customers,
  orderItems,
  orders,
  products,
  promotions,
  receivableInstallments,
  receivables,
  routeDays,
  visits,
} from '../schema';
import { defaultRepositoryContext, type RepositoryContext } from './repository.context';

const DEFAULT_ORDER_LIMIT = 100;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Only for older callers without a delivery date: the API requires one (ADR 0046). */
const DEFAULT_DELIVERY_DAYS = 7;
/** Due instants are noon of their local day, away from day boundaries. */
const DUE_TIME = '12:00';

export class SqliteOrderRepository implements IOrderRepositoryPort {
  constructor(private readonly ctx: RepositoryContext = defaultRepositoryContext) {}

  /** First payment of a sale: the customer's route day of the week after the delivery. */
  private firstDueDate(tx: DbExecutor, zoneId: string | null, deliveryDate: Date): Date {
    const weekdays = zoneId
      ? tx
          .select({ weekday: routeDays.weekday })
          .from(routeDays)
          .where(eq(routeDays.zoneId, zoneId))
          .all()
          .map((row) => row.weekday)
      : [];
    const [day] = collectionDates(toDateKey(deliveryDate), weekdays, 1);
    return zonedInstant(day as ReturnType<typeof toDateKey>, DUE_TIME);
  }

  public async findAll(filter: OrderFilter = {}): Promise<OrderEntity[]> {
    const conditions: SQL[] = [];
    if (filter.customerId) conditions.push(eq(orders.customerId, filter.customerId));
    if (filter.visitId) conditions.push(eq(orders.visitId, filter.visitId));

    const db = this.ctx.db();
    const rows = db
      .select()
      .from(orders)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(orders.createdAt))
      .limit(filter.limit ?? DEFAULT_ORDER_LIMIT)
      .all();
    return this.withItems(db, rows);
  }

  public async findById(id: string): Promise<OrderEntity | null> {
    const db = this.ctx.db();
    const row = db.select().from(orders).where(eq(orders.id, id)).get();
    return row ? (this.withItems(db, [row])[0] ?? null) : null;
  }

  public async create(input: CreateOrderInput, actor: ActorContext): Promise<OrderEntity> {
    if (input.items.length === 0) throw new OrderEmptyError();

    const id = this.ctx.newId();
    const now = this.ctx.now();
    const nowIso = now.toISOString();

    return this.ctx.db().transaction((tx) => {
      const customerRow = tx
        .select()
        .from(customers)
        .where(eq(customers.id, input.customerId))
        .get();
      if (!customerRow) throw new CustomerNotFoundError();
      const customer = CustomerRowMapper.toDomain(customerRow);
      if (!customer.canTakeOrders()) throw new OrderCustomerNotActiveError();
      const sellsWithOverdue = this.acceptsOverdueBalance(
        tx,
        customer.id,
        now,
        input.acceptOverdueBalance ?? false,
      );

      const { lines, totals } = this.priceLines(tx, id, input.items, now);
      const { deliveryDate, planType, installmentsCount, firstDueDate } = this.planOf(
        tx,
        input,
        customer.zoneId,
        now,
      );

      tx.insert(orders)
        .values({
          id,
          orderNumber: null,
          customerId: customer.id,
          customerName: customer.tradeName,
          visitId: input.visitId ?? null,
          sellerId: actor.userId,
          status: 'CONFIRMED',
          ...totals,
          estimatedDeliveryDate: deliveryDate.toISOString(),
          paymentPlanType: planType,
          installmentsCount,
          firstDueDate: firstDueDate.toISOString(),
          notes: input.notes ?? null,
          billingSyncStatus: 'PENDING',
          syncStatus: 'PENDING',
          createdAt: nowIso,
          updatedAt: nowIso,
        })
        .run();
      tx.insert(orderItems).values(lines).run();

      // Its account receivable, with the order id (the server creates the same one), so it can be
      // collected before the order is synced. It opens with the sale, invoiced or not (ADR 0046).
      {
        tx.insert(receivables)
          .values({
            id,
            customerId: customer.id,
            sellerId: actor.userId,
            orderId: id,
            source: 'ORDER',
            documentNumber: '',
            planType,
            issuedAt: nowIso,
            total: totals.total,
            status: 'OPEN',
            syncStatus: 'PENDING',
            updatedAt: nowIso,
          })
          .run();
        tx.insert(receivableInstallments)
          .values(
            buildSchedule(totals.total, planType, installmentsCount, firstDueDate).map(
              (installment) => ({
                id: this.ctx.newId(),
                receivableId: id,
                number: installment.number,
                dueDate: installment.dueDate,
                amount: installment.amount,
                status: 'PENDING',
              }),
            ),
          )
          .run();
      }

      const payload: CreateOrderRequestDto = {
        id,
        customerId: customer.id,
        visitId: input.visitId,
        items: lines.map((line) => ({
          productId: line.productId,
          quantity: line.quantity,
          expectedUnitPrice: line.unitPrice,
        })),
        // Explicit dates: the server builds exactly the same installments.
        estimatedDeliveryDate: toZonedIsoString(deliveryDate),
        notes: input.notes,
        paymentPlan: {
          type: planType,
          ...(planType === 'WEEKLY' && { installments: installmentsCount }),
          firstDueDate: toZonedIsoString(firstDueDate),
        },
        ...(sellsWithOverdue && { acceptOverdueBalance: true as const }),
      };
      enqueueOperation(
        tx,
        {
          idempotencyKey: buildIdempotencyKey('ORDER', 'CREATE', id, this.ctx.newId()),
          entityType: 'ORDER',
          entityId: id,
          action: 'CREATE',
          payload: compactPayload(payload),
          clientTimestamp: toZonedIsoString(now),
        },
        nowIso,
      );

      const row = tx.select().from(orders).where(eq(orders.id, id)).get();
      if (!row) throw new OrderNotFoundError();
      return OrderRowMapper.toDomain(row, lines);
    });
  }

  public async update(
    id: string,
    input: UpdateOrderInput,
    actor: ActorContext,
  ): Promise<OrderEntity> {
    if (input.items.length === 0) throw new OrderEmptyError();
    const now = this.ctx.now();
    const nowIso = now.toISOString();

    return this.ctx.db().transaction((tx) => {
      const row = tx.select().from(orders).where(eq(orders.id, id)).get();
      if (!row) throw new OrderNotFoundError();
      const current = OrderRowMapper.toDomain(row, []);
      const visit = current.visitId
        ? tx
            .select({ status: visits.status })
            .from(visits)
            .where(eq(visits.id, current.visitId))
            .get()
        : undefined;
      const receivable = tx
        .select({ paidAmount: receivables.paidAmount, external: receivables.externalPaidAmount })
        .from(receivables)
        .where(eq(receivables.id, id))
        .get();
      const collected = (receivable?.paidAmount ?? 0) + (receivable?.external ?? 0) > 0;
      if (
        current.sellerId !== actor.userId ||
        !current.canBeEdited(visit?.status === 'IN_PROGRESS', collected)
      ) {
        throw new OrderNotEditableError();
      }
      const customerRow = tx
        .select()
        .from(customers)
        .where(eq(customers.id, current.customerId))
        .get();
      if (!customerRow) throw new CustomerNotFoundError();
      const customer = CustomerRowMapper.toDomain(customerRow);

      const { lines, totals } = this.priceLines(tx, id, input.items, now);
      const { deliveryDate, planType, installmentsCount, firstDueDate } = this.planOf(
        tx,
        input,
        customer.zoneId,
        now,
      );

      tx.delete(orderItems).where(eq(orderItems.orderId, id)).run();
      tx.insert(orderItems).values(lines).run();
      tx.update(orders)
        .set({
          ...totals,
          estimatedDeliveryDate: deliveryDate.toISOString(),
          paymentPlanType: planType,
          installmentsCount,
          firstDueDate: firstDueDate.toISOString(),
          notes: input.notes ?? null,
          syncStatus: 'PENDING',
          updatedAt: nowIso,
        })
        .where(eq(orders.id, id))
        .run();

      // Nothing was collected: the installments are rebuilt from the new total and plan.
      if (receivable) {
        tx.update(receivables)
          .set({ total: totals.total, planType, syncStatus: 'PENDING', updatedAt: nowIso })
          .where(eq(receivables.id, id))
          .run();
        tx.delete(receivableInstallments).where(eq(receivableInstallments.receivableId, id)).run();
        tx.insert(receivableInstallments)
          .values(
            buildSchedule(totals.total, planType, installmentsCount, firstDueDate).map(
              (installment) => ({
                id: this.ctx.newId(),
                receivableId: id,
                number: installment.number,
                dueDate: installment.dueDate,
                amount: installment.amount,
                status: 'PENDING',
              }),
            ),
          )
          .run();
      }

      // After the ORDER / CREATE in the outbox: the server replays them in order (ADR 0048).
      const payload: UpdateOrderRequestDto = {
        items: lines.map((line) => ({
          productId: line.productId,
          quantity: line.quantity,
          expectedUnitPrice: line.unitPrice,
        })),
        estimatedDeliveryDate: toZonedIsoString(deliveryDate),
        notes: input.notes,
        paymentPlan: {
          type: planType,
          ...(planType === 'WEEKLY' && { installments: installmentsCount }),
        },
      };
      enqueueOperation(
        tx,
        {
          idempotencyKey: buildIdempotencyKey('ORDER', 'UPDATE', id, this.ctx.newId()),
          entityType: 'ORDER',
          entityId: id,
          action: 'UPDATE',
          payload: compactPayload(payload),
          clientTimestamp: toZonedIsoString(now),
        },
        nowIso,
      );

      const saved = tx.select().from(orders).where(eq(orders.id, id)).get();
      if (!saved) throw new OrderNotFoundError();
      return OrderRowMapper.toDomain(saved, lines);
    });
  }

  /** Lines priced with the same promotion engine as the API: the estimate matches the order. */
  private priceLines(
    tx: DbExecutor,
    orderId: string,
    inputs: readonly CreateOrderLineInput[],
    now: Date,
  ) {
    const nowIso = now.toISOString();
    const items = inputs.map((item) => {
      const product = tx.select().from(products).where(eq(products.id, item.productId)).get();
      if (!product || !product.isActive) throw new OrderProductUnavailableError(item.productId);
      return { product, quantity: item.quantity };
    });
    const activePromotions = tx
      .select()
      .from(promotions)
      .where(and(lte(promotions.startsAt, nowIso), gte(promotions.endsAt, nowIso)))
      .all()
      .map(CatalogRowMapper.toPromotion);
    const priced = priceOrder(items, activePromotions, now);
    const lines = priced.lines.map((line, index) => {
      const { product } = items[index];
      return {
        id: this.ctx.newId(),
        orderId,
        productId: product.id,
        productCode: product.code,
        productName: product.name,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        discount: line.discount,
        totalPrice: line.totalPrice,
        taxRate: line.taxRate,
        taxAmount: line.taxAmount,
        promotionName: line.promotion?.name ?? null,
      } satisfies OrderItemRow;
    });
    return { lines, totals: priced.totals };
  }

  /** Delivery and plan; collected from the week after the delivery (API ADR 0046). */
  private planOf(
    tx: DbExecutor,
    input: Pick<CreateOrderInput, 'estimatedDeliveryDate' | 'paymentPlan'>,
    zoneId: string | null,
    now: Date,
  ) {
    const deliveryDate = input.estimatedDeliveryDate
      ? new Date(input.estimatedDeliveryDate)
      : new Date(now.getTime() + DEFAULT_DELIVERY_DAYS * DAY_MS);
    const planType: PaymentPlanType = input.paymentPlan?.type ?? 'SINGLE';
    const installmentsCount = planType === 'WEEKLY' ? (input.paymentPlan?.installments ?? 2) : 1;
    const firstDueDate = this.firstDueDate(tx, zoneId, deliveryDate);
    return { deliveryDate, planType, installmentsCount, firstDueDate };
  }

  /**
   * Credit rule from the server settings: overdue installments stop new orders unless the seller
   * accepts it (API ADR 0070). True when this sale is one of those.
   */
  private acceptsOverdueBalance(
    db: DbExecutor,
    customerId: string,
    now: Date,
    accepted: boolean,
  ): boolean {
    const settings = readCollectionsSettings(db);
    if (!settings.blockOrdersWhenOverdue) return false;
    const installments = db
      .select({
        id: receivableInstallments.id,
        number: receivableInstallments.number,
        dueDate: receivableInstallments.dueDate,
        amount: receivableInstallments.amount,
        paidAmount: receivableInstallments.paidAmount,
        status: receivableInstallments.status,
      })
      .from(receivableInstallments)
      .innerJoin(receivables, eq(receivables.id, receivableInstallments.receivableId))
      .where(and(eq(receivables.customerId, customerId), eq(receivables.status, 'OPEN')))
      .all()
      .map((row) => ({ ...row, status: row.status as 'PENDING' | 'PARTIAL' | 'PAID' }));
    const overdue = overdueAmountOf(installments, now, settings.overdueGraceDays);
    if (toCents(overdue) <= 0) return false;
    if (!accepted) {
      throw new OrderCustomerOverdueError(`$${fromCents(toCents(overdue)).toFixed(2)}`);
    }
    return true;
  }

  private withItems(db: DbExecutor, rows: OrderRow[]): OrderEntity[] {
    if (rows.length === 0) return [];
    const items = db
      .select()
      .from(orderItems)
      .where(
        inArray(
          orderItems.orderId,
          rows.map((row) => row.id),
        ),
      )
      .all();
    return rows.map((row) =>
      OrderRowMapper.toDomain(
        row,
        items.filter((item) => item.orderId === row.id),
      ),
    );
  }
}

export const sqliteOrderRepository = new SqliteOrderRepository();
