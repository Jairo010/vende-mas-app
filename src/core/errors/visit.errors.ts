import { DomainError } from './domain.error';

export class VisitNotFoundError extends DomainError {
  public readonly code = 'VISIT_NOT_FOUND';

  constructor(message = 'La visita no existe en este dispositivo', details?: unknown) {
    super(message, 404, details);
  }
}

export class VisitInvalidTransitionError extends DomainError {
  public readonly code = 'VISIT_INVALID_TRANSITION';

  constructor(from: string, to: string) {
    super(`La visita no puede pasar de ${from} a ${to}`, 409, { from, to });
  }
}

export class VisitOutcomeNotAllowedError extends DomainError {
  public readonly code = 'VISIT_OUTCOME_NOT_ALLOWED';

  constructor(type: string, outcome: string) {
    super(`El resultado ${outcome} no aplica a una visita de tipo ${type}`, 422, {
      type,
      outcome,
    });
  }
}

export class VisitStorePhotoRequiredError extends DomainError {
  public readonly code = 'VISIT_STORE_PHOTO_REQUIRED';

  constructor(
    message = 'Este local aún no tiene foto: toma la foto del local para cerrar la visita',
    details?: unknown,
  ) {
    super(message, 422, details);
  }
}

export class VisitNotesRequiredError extends DomainError {
  public readonly code = 'VISIT_NOTES_REQUIRED';

  constructor(minLength: number) {
    super(`Escribe las notas de la visita (mínimo ${minLength} caracteres)`, 422, { minLength });
  }
}

export class VisitFailureReasonRequiredError extends DomainError {
  public readonly code = 'VISIT_FAILURE_REASON_REQUIRED';

  constructor(allowed: readonly string[]) {
    super('Elige el motivo por el que no se logró la visita', 422, { allowed });
  }
}

export class VisitInvalidFailureReasonError extends DomainError {
  public readonly code = 'VISIT_INVALID_FAILURE_REASON';

  constructor(reason: string, allowed: readonly string[]) {
    super(`El motivo ${reason} no aplica aquí`, 422, { reason, allowed });
  }
}

export class VisitAlreadyInProgressError extends DomainError {
  public readonly code = 'VISIT_ALREADY_IN_PROGRESS';

  constructor(activeVisitId: string) {
    super('Ya tienes una visita en curso: finalízala antes de iniciar otra', 409, {
      activeVisitId,
    });
  }
}

/** A visit is started on its own day only (API ADR 0048). */
export class VisitNotForTodayError extends DomainError {
  public readonly code = 'VISIT_NOT_FOR_TODAY';

  constructor(scheduledDay: string) {
    super('Esta visita no es de hoy: reagéndala para iniciarla', 422, { scheduledDay });
  }
}

/** Moved to today or later, never to a day already gone (API ADR 0054). */
export class VisitRescheduleToPastError extends DomainError {
  public readonly code = 'VISIT_RESCHEDULE_TO_PAST';

  constructor(day: string) {
    super('No puedes reprogramar a un día que ya pasó: elige hoy o una fecha futura', 422, {
      day,
    });
  }
}

/** The seller already visits the customer that day (API ADR 0074). */
export class VisitAlreadyScheduledError extends DomainError {
  public readonly code = 'VISIT_ALREADY_SCHEDULED';

  /** `otherSeller`: the one chosen for the visit, when it is not the person who schedules it. */
  constructor(existingId: string, otherSeller?: string | null) {
    super(
      otherSeller
        ? `Ya existe una tarea para ese día con ${otherSeller}: cambia la fecha o el vendedor`
        : 'Este cliente ya tiene una tarea para ese día: elige otra fecha',
      409,
      { existingId },
    );
  }
}

/** A visit is moved at most one month ahead (API ADR 0059). */
export class VisitRescheduleTooFarError extends DomainError {
  public readonly code = 'VISIT_RESCHEDULE_TOO_FAR';

  constructor(day: string, limit: string) {
    super('Solo puedes reprogramar hasta un mes desde hoy', 422, { day, limit });
  }
}

/** "No le interesa" deactivates the customer: the seller says why (API ADR 0048). */
export class VisitLostReasonRequiredError extends DomainError {
  public readonly code = 'VISIT_LOST_REASON_REQUIRED';

  constructor(minDetailLength: number) {
    super(
      `Elige por qué el cliente ya no compra y escribe el detalle (mínimo ${minDetailLength} caracteres)`,
      422,
      { minDetailLength },
    );
  }
}

export class VisitCustomerNotInvoiceableError extends DomainError {
  public readonly code = 'VISIT_CUSTOMER_NOT_INVOICEABLE';

  constructor(
    message = 'El cliente aún es prospecto: completa sus datos de facturación primero',
    details?: unknown,
  ) {
    super(message, 422, details);
  }
}

export class VisitParentNotFoundError extends DomainError {
  public readonly code = 'VISIT_PARENT_NOT_FOUND';

  constructor(message = 'La visita de origen no existe o es de otro cliente', details?: unknown) {
    super(message, 404, details);
  }
}
