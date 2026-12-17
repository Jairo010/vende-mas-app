// This file is required for Expo/React Native SQLite migrations - https://orm.drizzle.team/quick-sqlite/expo

import journal from './meta/_journal.json';
import m0000 from './0000_init_offline_store.sql';
import m0001 from './0001_collections.sql';
import m0002 from './0002_visit_optional_time.sql';
import m0003 from './0003_customer_zones.sql';
import m0004 from './0004_order_taking.sql';
import m0005 from './0005_visit_failure_reason.sql';
import m0006 from './0006_visit_postpone.sql';
import m0007 from './0007_route_days.sql';
import m0008 from './0008_order_invoiced_at.sql';
import m0009 from './0009_order_seller_number.sql';
import m0010 from './0010_payment_balances.sql';
import m0011 from './0011_sale_filters.sql';
import m0012 from './0012_customers_awaiting_route.sql';
import m0013 from './0013_customers_lost.sql';
import m0014 from './0014_payments_receipt_id.sql';
import m0015 from './0015_visit_reschedules.sql';
import m0016 from './0016_visit_replacements.sql';
import m0017 from './0017_visit_planned_day.sql';
import m0018 from './0018_receivable_billing.sql';

  export default {
    journal,
    migrations: {
      m0000,
m0001,
m0002,
m0003,
m0004,
m0005,
m0006,
m0007,
m0008,
m0009,
m0010,
m0011,
m0012,
m0013,
m0014,
m0015,
m0016,
m0017,
m0018
    }
  }
  