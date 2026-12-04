import { asc } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  coupons,
  customerAccounts,
  customerEmailCampaigns,
  customerVisitLogs,
  customerWishlists,
  deliveryDrivers,
  deliveryZones,
  invoices,
  loyaltyCustomers,
  onlineOrders,
  productAnalyticsEvents,
  productReviews,
  products,
  seoSettings,
  staffAccounts,
  storeSettings,
  supportMessages,
  supportSessions,
  transactions,
} from '../db/schema.ts';

function escapeMysqlString(val: string): string {
  return (
    "'" +
    val
      .replace(/\\/g, '\\\\')
      .replace(/\0/g, '\\0')
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r')
      .replace(/'/g, "\\'")
      .replace(/"/g, '\\"') +
    "'"
  );
}

function toMysqlLiteral(val: unknown): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'boolean') return val ? '1' : '0';
  if (typeof val === 'number') {
    return Number.isFinite(val) ? String(val) : '0';
  }
  if (val instanceof Date) {
    const iso = val.toISOString().replace('T', ' ').slice(0, 19);
    return `'${iso}'`;
  }
  return escapeMysqlString(String(val));
}

function buildInserts(
  tableName: string,
  columns: string[],
  rows: Array<Record<string, unknown>>
): string {
  if (rows.length === 0) {
    return `-- لا توجد سجلات حالياً في جدول \`${tableName}\`\n`;
  }
  const colsSql = columns.map((c) => `\`${c}\``).join(', ');
  const valueLines = rows.map((row) => {
    const vals = columns.map((col) => toMysqlLiteral(row[col])).join(', ');
    return `  (${vals})`;
  });
  return `INSERT INTO \`${tableName}\` (${colsSql}) VALUES\n${valueLines.join(',\n')};\n`;
}

const MYSQL_SCHEMA_DDL = `-- ============================================================================
-- Modana Storefront & ERP - MySQL 8.0 Database Export
-- Generated at: {{GENERATED_AT}}
-- Charset: utf8mb4 / Collation: utf8mb4_unicode_ci
-- ============================================================================

SET NAMES utf8mb4;
SET TIME_ZONE = '+00:00';
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS \`customer_email_campaigns\`;
DROP TABLE IF EXISTS \`customer_wishlists\`;
DROP TABLE IF EXISTS \`customer_visits\`;
DROP TABLE IF EXISTS \`customer_accounts\`;
DROP TABLE IF EXISTS \`support_messages\`;
DROP TABLE IF EXISTS \`support_sessions\`;
DROP TABLE IF EXISTS \`product_analytics_events\`;
DROP TABLE IF EXISTS \`seo_settings\`;
DROP TABLE IF EXISTS \`online_orders\`;
DROP TABLE IF EXISTS \`invoices\`;
DROP TABLE IF EXISTS \`transactions\`;
DROP TABLE IF EXISTS \`delivery_zones\`;
DROP TABLE IF EXISTS \`delivery_drivers\`;
DROP TABLE IF EXISTS \`loyalty_customers\`;
DROP TABLE IF EXISTS \`coupons\`;
DROP TABLE IF EXISTS \`products\`;
DROP TABLE IF EXISTS \`store_settings\`;
DROP TABLE IF EXISTS \`staff_accounts\`;

CREATE TABLE \`staff_accounts\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`username\` VARCHAR(64) NOT NULL,
  \`password_hash\` VARCHAR(255) NOT NULL,
  \`full_name\` VARCHAR(120) NOT NULL,
  \`role\` VARCHAR(80) NOT NULL DEFAULT 'مدير النظام',
  \`permissions_json\` TEXT NOT NULL,
  \`active\` TINYINT(1) NOT NULL DEFAULT 1,
  \`is_owner\` TINYINT(1) NOT NULL DEFAULT 0,
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
  \`updated_at\` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uq_staff_username\` (\`username\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE \`store_settings\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`store_name\` VARCHAR(100) NOT NULL DEFAULT 'مودانا',
  \`currency\` VARCHAR(16) NOT NULL DEFAULT '$',
  \`low_stock_threshold\` INT NOT NULL DEFAULT 4,
  \`receipt_footer\` VARCHAR(500) NOT NULL,
  \`free_delivery_threshold\` DOUBLE NOT NULL DEFAULT 150,
  \`loyalty_points_per_currency\` DOUBLE NOT NULL DEFAULT 1,
  \`loyalty_point_value\` DOUBLE NOT NULL DEFAULT 0.1,
  \`loyalty_min_redeem\` INT NOT NULL DEFAULT 20,
  \`updated_at\` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE \`products\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`code\` VARCHAR(64) NOT NULL,
  \`barcode\` VARCHAR(64) NOT NULL,
  \`name\` VARCHAR(200) NOT NULL,
  \`category\` VARCHAR(80) NOT NULL,
  \`sub_type\` VARCHAR(80) NOT NULL,
  \`size\` VARCHAR(40) NOT NULL,
  \`color\` VARCHAR(64) NOT NULL,
  \`cost\` DOUBLE NOT NULL DEFAULT 0,
  \`price\` DOUBLE NOT NULL,
  \`stock\` INT NOT NULL DEFAULT 0,
  \`badge\` VARCHAR(32) NOT NULL DEFAULT 'عادي',
  \`discount_percent\` DOUBLE NOT NULL DEFAULT 0,
  \`image_url\` VARCHAR(512) NOT NULL,
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uq_products_code\` (\`code\`),
  UNIQUE KEY \`uq_products_barcode\` (\`barcode\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE \`coupons\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`code\` VARCHAR(40) NOT NULL,
  \`type\` VARCHAR(20) NOT NULL DEFAULT 'percent',
  \`value\` DOUBLE NOT NULL,
  \`min_order_amount\` DOUBLE NOT NULL DEFAULT 0,
  \`max_uses\` INT NOT NULL DEFAULT 100,
  \`used_count\` INT NOT NULL DEFAULT 0,
  \`expires_at\` VARCHAR(32) DEFAULT NULL,
  \`active\` TINYINT(1) NOT NULL DEFAULT 1,
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uq_coupons_code\` (\`code\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE \`loyalty_customers\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`full_name\` VARCHAR(120) NOT NULL,
  \`phone\` VARCHAR(40) NOT NULL,
  \`points\` INT NOT NULL DEFAULT 0,
  \`total_spent\` DOUBLE NOT NULL DEFAULT 0,
  \`orders_count\` INT NOT NULL DEFAULT 0,
  \`tier\` VARCHAR(40) NOT NULL DEFAULT 'برونزي',
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
  \`updated_at\` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uq_loyalty_phone\` (\`phone\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE \`delivery_drivers\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`name\` VARCHAR(120) NOT NULL,
  \`phone\` VARCHAR(40) NOT NULL,
  \`vehicle_type\` VARCHAR(32) NOT NULL DEFAULT 'دراجة',
  \`vehicle_details\` VARCHAR(160) NOT NULL DEFAULT '',
  \`status\` VARCHAR(32) NOT NULL DEFAULT 'متاح',
  \`deliveries_count\` INT NOT NULL DEFAULT 0,
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE \`delivery_zones\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`name\` VARCHAR(100) NOT NULL,
  \`fee\` DOUBLE NOT NULL DEFAULT 3,
  \`estimated_time\` VARCHAR(80) NOT NULL DEFAULT '30 - 45 دقيقة',
  \`vehicle_preference\` VARCHAR(32) NOT NULL DEFAULT 'الكل',
  \`active\` TINYINT(1) NOT NULL DEFAULT 1,
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uq_zones_name\` (\`name\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE \`invoices\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`invoice_number\` VARCHAR(64) NOT NULL,
  \`customer_name\` VARCHAR(140) NOT NULL,
  \`customer_phone\` VARCHAR(40) DEFAULT NULL,
  \`payment_method\` VARCHAR(80) NOT NULL,
  \`source\` VARCHAR(32) NOT NULL DEFAULT 'pos',
  \`subtotal\` DOUBLE NOT NULL,
  \`discount_type\` VARCHAR(20) NOT NULL DEFAULT 'fixed',
  \`discount_value\` DOUBLE NOT NULL DEFAULT 0,
  \`discount\` DOUBLE NOT NULL DEFAULT 0,
  \`coupon_code\` VARCHAR(40) DEFAULT NULL,
  \`coupon_discount\` DOUBLE NOT NULL DEFAULT 0,
  \`loyalty_points_used\` INT NOT NULL DEFAULT 0,
  \`loyalty_discount\` DOUBLE NOT NULL DEFAULT 0,
  \`loyalty_points_earned\` INT NOT NULL DEFAULT 0,
  \`total\` DOUBLE NOT NULL,
  \`cashier_uid\` VARCHAR(80) DEFAULT NULL,
  \`items_json\` LONGTEXT NOT NULL,
  \`sale_date\` VARCHAR(20) NOT NULL,
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uq_invoices_number\` (\`invoice_number\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE \`online_orders\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`order_number\` VARCHAR(64) NOT NULL,
  \`customer_id\` INT UNSIGNED DEFAULT NULL,
  \`customer_name\` VARCHAR(140) NOT NULL,
  \`phone\` VARCHAR(40) NOT NULL,
  \`address\` VARCHAR(300) NOT NULL,
  \`items_json\` LONGTEXT NOT NULL,
  \`subtotal\` DOUBLE NOT NULL,
  \`coupon_code\` VARCHAR(40) DEFAULT NULL,
  \`coupon_discount\` DOUBLE NOT NULL DEFAULT 0,
  \`loyalty_points_used\` INT NOT NULL DEFAULT 0,
  \`loyalty_discount\` DOUBLE NOT NULL DEFAULT 0,
  \`loyalty_points_earned\` INT NOT NULL DEFAULT 0,
  \`delivery_zone_name\` VARCHAR(100) NOT NULL DEFAULT 'وسط المدينة',
  \`delivery_fee\` DOUBLE NOT NULL DEFAULT 3,
  \`total\` DOUBLE NOT NULL,
  \`driver_id\` INT UNSIGNED DEFAULT NULL,
  \`driver\` VARCHAR(120) NOT NULL DEFAULT 'غير معين',
  \`status\` VARCHAR(40) NOT NULL DEFAULT 'قيد الانتظار',
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uq_orders_number\` (\`order_number\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE \`transactions\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`trx_number\` VARCHAR(64) NOT NULL,
  \`type\` VARCHAR(24) NOT NULL,
  \`category\` VARCHAR(100) NOT NULL,
  \`description\` VARCHAR(300) NOT NULL,
  \`amount\` DOUBLE NOT NULL,
  \`trx_date\` VARCHAR(20) NOT NULL,
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uq_trx_number\` (\`trx_number\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE \`support_sessions\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`session_key\` VARCHAR(80) NOT NULL,
  \`customer_name\` VARCHAR(120) NOT NULL DEFAULT 'زائر المتجر',
  \`customer_phone\` VARCHAR(40) NOT NULL DEFAULT '',
  \`mode\` VARCHAR(16) NOT NULL DEFAULT 'bot',
  \`status\` VARCHAR(16) NOT NULL DEFAULT 'open',
  \`unread_admin_count\` INT NOT NULL DEFAULT 0,
  \`last_message_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uq_support_session_key\` (\`session_key\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE \`support_messages\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`session_id\` INT UNSIGNED NOT NULL,
  \`sender\` VARCHAR(24) NOT NULL,
  \`sender_name\` VARCHAR(120) NOT NULL,
  \`content\` TEXT NOT NULL,
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_support_msg_session\` (\`session_id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE \`product_analytics_events\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`event_type\` VARCHAR(24) NOT NULL,
  \`product_id\` INT UNSIGNED DEFAULT NULL,
  \`search_query\` VARCHAR(160) DEFAULT NULL,
  \`category\` VARCHAR(80) DEFAULT NULL,
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE \`seo_settings\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`site_title\` VARCHAR(220) NOT NULL,
  \`meta_description\` TEXT NOT NULL,
  \`meta_keywords\` TEXT NOT NULL,
  \`og_image\` VARCHAR(512) NOT NULL,
  \`robots_directive\` VARCHAR(64) NOT NULL DEFAULT 'index, follow',
  \`google_verification\` VARCHAR(160) NOT NULL DEFAULT '',
  \`section_meta_json\` LONGTEXT NOT NULL,
  \`updated_at\` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE \`customer_accounts\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`email\` VARCHAR(160) NOT NULL,
  \`password_hash\` VARCHAR(255) NOT NULL,
  \`full_name\` VARCHAR(120) NOT NULL,
  \`phone\` VARCHAR(40) NOT NULL DEFAULT '',
  \`shipping_address\` VARCHAR(300) NOT NULL DEFAULT '',
  \`shipping_zone_id\` INT UNSIGNED DEFAULT NULL,
  \`email_subscribed\` TINYINT(1) NOT NULL DEFAULT 1,
  \`total_visit_seconds\` INT NOT NULL DEFAULT 0,
  \`visit_count\` INT NOT NULL DEFAULT 1,
  \`last_visit_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
  \`updated_at\` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`uq_customer_email\` (\`email\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE \`customer_visit_logs\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`customer_id\` INT UNSIGNED NOT NULL,
  \`section_path\` VARCHAR(160) NOT NULL DEFAULT '/',
  \`duration_seconds\` INT NOT NULL DEFAULT 0,
  \`visited_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_visit_logs_customer\` (\`customer_id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE \`customer_wishlists\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`customer_id\` INT UNSIGNED NOT NULL,
  \`product_id\` INT UNSIGNED NOT NULL,
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_wishlist_customer\` (\`customer_id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE \`customer_email_campaigns\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`customer_id\` INT UNSIGNED NOT NULL,
  \`customer_email\` VARCHAR(160) NOT NULL,
  \`customer_name\` VARCHAR(120) NOT NULL,
  \`subject\` VARCHAR(255) NOT NULL,
  \`recommended_products_json\` LONGTEXT NOT NULL,
  \`loyalty_points_snapshot\` INT NOT NULL DEFAULT 0,
  \`status\` VARCHAR(40) NOT NULL DEFAULT 'تم الإرسال',
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_campaigns_customer\` (\`customer_id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE \`product_reviews\` (
  \`id\` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  \`product_id\` INT UNSIGNED NOT NULL,
  \`customer_id\` INT UNSIGNED NOT NULL,
  \`customer_name\` VARCHAR(120) NOT NULL,
  \`rating\` INT NOT NULL,
  \`comment\` TEXT NOT NULL,
  \`verified_purchase\` TINYINT(1) NOT NULL DEFAULT 1,
  \`created_at\` DATETIME DEFAULT CURRENT_TIMESTAMP,
  \`updated_at\` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (\`id\`),
  KEY \`idx_reviews_product\` (\`product_id\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`;

export async function generateMysqlDumpSql(): Promise<string> {
  const [
    staffRows,
    settingsRows,
    productRows,
    couponRows,
    loyaltyRows,
    driverRows,
    zoneRows,
    invoiceRows,
    orderRows,
    trxRows,
    supportSessionRows,
    supportMessageRows,
    analyticsRows,
    seoRows,
    customerRows,
    visitRows,
    wishlistRows,
    campaignRows,
    reviewRows,
  ] = await Promise.all([
    db.select().from(staffAccounts).orderBy(asc(staffAccounts.id)),
    db.select().from(storeSettings).orderBy(asc(storeSettings.id)),
    db.select().from(products).orderBy(asc(products.id)),
    db.select().from(coupons).orderBy(asc(coupons.id)),
    db.select().from(loyaltyCustomers).orderBy(asc(loyaltyCustomers.id)),
    db.select().from(deliveryDrivers).orderBy(asc(deliveryDrivers.id)),
    db.select().from(deliveryZones).orderBy(asc(deliveryZones.id)),
    db.select().from(invoices).orderBy(asc(invoices.id)),
    db.select().from(onlineOrders).orderBy(asc(onlineOrders.id)),
    db.select().from(transactions).orderBy(asc(transactions.id)),
    db.select().from(supportSessions).orderBy(asc(supportSessions.id)),
    db.select().from(supportMessages).orderBy(asc(supportMessages.id)),
    db.select().from(productAnalyticsEvents).orderBy(asc(productAnalyticsEvents.id)),
    db.select().from(seoSettings).orderBy(asc(seoSettings.id)),
    db.select().from(customerAccounts).orderBy(asc(customerAccounts.id)),
    db.select().from(customerVisitLogs).orderBy(asc(customerVisitLogs.id)),
    db.select().from(customerWishlists).orderBy(asc(customerWishlists.id)),
    db.select().from(customerEmailCampaigns).orderBy(asc(customerEmailCampaigns.id)),
    db.select().from(productReviews).orderBy(asc(productReviews.id)),
  ]);

  const sections: string[] = [
    MYSQL_SCHEMA_DDL.replace('{{GENERATED_AT}}', new Date().toISOString()),
    '-- ============================================================================',
    '-- Live Store Data Inserts (Password hashes are masked for security)',
    '-- ============================================================================\n',
    buildInserts(
      'staff_accounts',
      ['id', 'username', 'password_hash', 'full_name', 'role', 'permissions_json', 'active', 'is_owner', 'created_at', 'updated_at'],
      staffRows.map((r) => ({
        id: r.id,
        username: r.username,
        password_hash: 'RESET_REQUIRED_ON_IMPORT',
        full_name: r.fullName,
        role: r.role,
        permissions_json: r.permissionsJson,
        active: r.active,
        is_owner: r.isOwner,
        created_at: r.createdAt,
        updated_at: r.updatedAt,
      }))
    ),
    buildInserts(
      'store_settings',
      ['id', 'store_name', 'currency', 'low_stock_threshold', 'receipt_footer', 'free_delivery_threshold', 'loyalty_points_per_currency', 'loyalty_point_value', 'loyalty_min_redeem', 'updated_at'],
      settingsRows.map((r) => ({
        id: r.id,
        store_name: r.storeName,
        currency: r.currency,
        low_stock_threshold: r.lowStockThreshold,
        receipt_footer: r.receiptFooter,
        free_delivery_threshold: r.freeDeliveryThreshold,
        loyalty_points_per_currency: r.loyaltyPointsPerCurrency,
        loyalty_point_value: r.loyaltyPointValue,
        loyalty_min_redeem: r.loyaltyMinRedeem,
        updated_at: r.updatedAt,
      }))
    ),
    buildInserts(
      'products',
      ['id', 'code', 'barcode', 'name', 'category', 'sub_type', 'size', 'color', 'cost', 'price', 'stock', 'badge', 'discount_percent', 'image_url', 'created_at'],
      productRows.map((r) => ({
        id: r.id,
        code: r.code,
        barcode: r.barcode,
        name: r.name,
        category: r.category,
        sub_type: r.subType,
        size: r.size,
        color: r.color,
        cost: r.cost,
        price: r.price,
        stock: r.stock,
        badge: r.badge,
        discount_percent: r.discountPercent,
        image_url: r.imageUrl,
        created_at: r.createdAt,
      }))
    ),
    buildInserts(
      'coupons',
      ['id', 'code', 'type', 'value', 'min_order_amount', 'max_uses', 'used_count', 'expires_at', 'active', 'created_at'],
      couponRows.map((r) => ({
        id: r.id,
        code: r.code,
        type: r.type,
        value: r.value,
        min_order_amount: r.minOrderAmount,
        max_uses: r.maxUses,
        used_count: r.usedCount,
        expires_at: r.expiresAt,
        active: r.active,
        created_at: r.createdAt,
      }))
    ),
    buildInserts(
      'loyalty_customers',
      ['id', 'full_name', 'phone', 'points', 'total_spent', 'orders_count', 'tier', 'created_at', 'updated_at'],
      loyaltyRows.map((r) => ({
        id: r.id,
        full_name: r.fullName,
        phone: r.phone,
        points: r.points,
        total_spent: r.totalSpent,
        orders_count: r.ordersCount,
        tier: r.tier,
        created_at: r.createdAt,
        updated_at: r.updatedAt,
      }))
    ),
    buildInserts(
      'delivery_drivers',
      ['id', 'name', 'phone', 'vehicle_type', 'vehicle_details', 'status', 'deliveries_count', 'created_at'],
      driverRows.map((r) => ({
        id: r.id,
        name: r.name,
        phone: r.phone,
        vehicle_type: r.vehicleType,
        vehicle_details: r.vehicleDetails,
        status: r.status,
        deliveries_count: r.deliveriesCount,
        created_at: r.createdAt,
      }))
    ),
    buildInserts(
      'delivery_zones',
      ['id', 'name', 'fee', 'estimated_time', 'vehicle_preference', 'active', 'created_at'],
      zoneRows.map((r) => ({
        id: r.id,
        name: r.name,
        fee: r.fee,
        estimated_time: r.estimatedTime,
        vehicle_preference: r.vehiclePreference,
        active: r.active,
        created_at: r.createdAt,
      }))
    ),
    buildInserts(
      'invoices',
      ['id', 'invoice_number', 'customer_name', 'customer_phone', 'payment_method', 'source', 'subtotal', 'discount_type', 'discount_value', 'discount', 'coupon_code', 'coupon_discount', 'loyalty_points_used', 'loyalty_discount', 'loyalty_points_earned', 'total', 'cashier_uid', 'items_json', 'sale_date', 'created_at'],
      invoiceRows.map((r) => ({
        id: r.id,
        invoice_number: r.invoiceNumber,
        customer_name: r.customerName,
        customer_phone: r.customerPhone,
        payment_method: r.paymentMethod,
        source: r.source,
        subtotal: r.subtotal,
        discount_type: r.discountType,
        discount_value: r.discountValue,
        discount: r.discount,
        coupon_code: r.couponCode,
        coupon_discount: r.couponDiscount,
        loyalty_points_used: r.loyaltyPointsUsed,
        loyalty_discount: r.loyaltyDiscount,
        loyalty_points_earned: r.loyaltyPointsEarned,
        total: r.total,
        cashier_uid: r.cashierUid,
        items_json: r.itemsJson,
        sale_date: r.saleDate,
        created_at: r.createdAt,
      }))
    ),
    buildInserts(
      'online_orders',
      ['id', 'order_number', 'customer_id', 'customer_name', 'phone', 'address', 'items_json', 'subtotal', 'coupon_code', 'coupon_discount', 'loyalty_points_used', 'loyalty_discount', 'loyalty_points_earned', 'delivery_zone_name', 'delivery_fee', 'total', 'driver_id', 'driver', 'status', 'created_at'],
      orderRows.map((r) => ({
        id: r.id,
        order_number: r.orderNumber,
        customer_id: r.customerId,
        customer_name: r.customerName,
        phone: r.phone,
        address: r.address,
        items_json: r.itemsJson,
        subtotal: r.subtotal,
        coupon_code: r.couponCode,
        coupon_discount: r.couponDiscount,
        loyalty_points_used: r.loyaltyPointsUsed,
        loyalty_discount: r.loyaltyDiscount,
        loyalty_points_earned: r.loyaltyPointsEarned,
        delivery_zone_name: r.deliveryZoneName,
        delivery_fee: r.deliveryFee,
        total: r.total,
        driver_id: r.driverId,
        driver: r.driver,
        status: r.status,
        created_at: r.createdAt,
      }))
    ),
    buildInserts(
      'transactions',
      ['id', 'trx_number', 'type', 'category', 'description', 'amount', 'trx_date', 'created_at'],
      trxRows.map((r) => ({
        id: r.id,
        trx_number: r.trxNumber,
        type: r.type,
        category: r.category,
        description: r.description,
        amount: r.amount,
        trx_date: r.trxDate,
        created_at: r.createdAt,
      }))
    ),
    buildInserts(
      'support_sessions',
      ['id', 'session_key', 'customer_name', 'customer_phone', 'mode', 'status', 'unread_admin_count', 'last_message_at', 'created_at'],
      supportSessionRows.map((r) => ({
        id: r.id,
        session_key: r.sessionKey,
        customer_name: r.customerName,
        customer_phone: r.customerPhone,
        mode: r.mode,
        status: r.status,
        unread_admin_count: r.unreadAdminCount,
        last_message_at: r.lastMessageAt,
        created_at: r.createdAt,
      }))
    ),
    buildInserts(
      'support_messages',
      ['id', 'session_id', 'sender', 'sender_name', 'content', 'created_at'],
      supportMessageRows.map((r) => ({
        id: r.id,
        session_id: r.sessionId,
        sender: r.sender,
        sender_name: r.senderName,
        content: r.content,
        created_at: r.createdAt,
      }))
    ),
    buildInserts(
      'product_analytics_events',
      ['id', 'event_type', 'product_id', 'search_query', 'category', 'created_at'],
      analyticsRows.map((r) => ({
        id: r.id,
        event_type: r.eventType,
        product_id: r.productId,
        search_query: r.searchQuery,
        category: r.category,
        created_at: r.createdAt,
      }))
    ),
    buildInserts(
      'seo_settings',
      ['id', 'site_title', 'meta_description', 'meta_keywords', 'og_image', 'robots_directive', 'google_verification', 'section_meta_json', 'updated_at'],
      seoRows.map((r) => ({
        id: r.id,
        site_title: r.siteTitle,
        meta_description: r.metaDescription,
        meta_keywords: r.metaKeywords,
        og_image: r.ogImage,
        robots_directive: r.robotsDirective,
        google_verification: r.googleVerification,
        section_meta_json: r.sectionMetaJson,
        updated_at: r.updatedAt,
      }))
    ),
    buildInserts(
      'customer_accounts',
      ['id', 'email', 'password_hash', 'full_name', 'phone', 'shipping_address', 'shipping_zone_id', 'email_subscribed', 'total_visit_seconds', 'visit_count', 'last_visit_at', 'created_at', 'updated_at'],
      customerRows.map((r) => ({
        id: r.id,
        email: r.email,
        password_hash: 'RESET_REQUIRED_ON_IMPORT',
        full_name: r.fullName,
        phone: r.phone,
        shipping_address: r.shippingAddress,
        shipping_zone_id: r.shippingZoneId,
        email_subscribed: r.emailSubscribed,
        total_visit_seconds: r.totalVisitSeconds,
        visit_count: r.visitCount,
        last_visit_at: r.lastVisitAt,
        created_at: r.createdAt,
        updated_at: r.updatedAt,
      }))
    ),
    buildInserts(
      'customer_visit_logs',
      ['id', 'customer_id', 'section_path', 'duration_seconds', 'visited_at'],
      visitRows.map((r) => ({
        id: r.id,
        customer_id: r.customerId,
        section_path: r.sectionPath,
        duration_seconds: r.durationSeconds,
        visited_at: r.visitedAt,
      }))
    ),
    buildInserts(
      'customer_wishlists',
      ['id', 'customer_id', 'product_id', 'created_at'],
      wishlistRows.map((r) => ({
        id: r.id,
        customer_id: r.customerId,
        product_id: r.productId,
        created_at: r.createdAt,
      }))
    ),
    buildInserts(
      'customer_email_campaigns',
      ['id', 'customer_id', 'customer_email', 'customer_name', 'subject', 'recommended_products_json', 'loyalty_points_snapshot', 'status', 'created_at'],
      campaignRows.map((r) => ({
        id: r.id,
        customer_id: r.customerId,
        customer_email: r.customerEmail,
        customer_name: r.customerName,
        subject: r.subject,
        recommended_products_json: r.recommendedProductsJson,
        loyalty_points_snapshot: r.loyaltyPointsSnapshot,
        status: r.status,
        created_at: r.createdAt,
      }))
    ),
    buildInserts(
      'product_reviews',
      ['id', 'product_id', 'customer_id', 'customer_name', 'rating', 'comment', 'verified_purchase', 'created_at', 'updated_at'],
      reviewRows.map((r) => ({
        id: r.id,
        product_id: r.productId,
        customer_id: r.customerId,
        customer_name: r.customerName,
        rating: r.rating,
        comment: r.comment,
        verified_purchase: r.verifiedPurchase,
        created_at: r.createdAt,
        updated_at: r.updatedAt,
      }))
    ),
    'SET FOREIGN_KEY_CHECKS = 1;\n',
  ];

  return sections.join('\n');
}
