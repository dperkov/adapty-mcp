/**
 * TypeScript interfaces mirroring the Adapty server-side API data model.
 * These are intentionally permissive (most fields optional) so the server keeps
 * working if Adapty adds or omits fields over time.
 */

export interface CustomAttribute {
  key: string;
  value: string | number;
}

export interface AccessLevel {
  access_level_id?: string;
  store?: string;
  store_product_id?: string;
  store_base_plan_id?: string | null;
  store_transaction_id?: string;
  store_original_transaction_id?: string;
  offer?: Offer | null;
  starts_at?: string | null;
  purchased_at?: string;
  originally_purchased_at?: string;
  expires_at?: string | null;
  renewal_cancelled_at?: string | null;
  billing_issue_detected_at?: string | null;
  is_in_grace_period?: boolean;
  cancellation_reason?: string | null;
}

export interface Offer {
  category?: string;
  type?: string;
  id?: string | null;
}

export interface Subscription {
  store?: string;
  store_product_id?: string;
  store_base_plan_id?: string | null;
  store_transaction_id?: string;
  store_original_transaction_id?: string;
  offer?: Offer | null;
  environment?: string;
  purchased_at?: string;
  originally_purchased_at?: string;
  expires_at?: string | null;
  renewal_cancelled_at?: string | null;
  billing_issue_detected_at?: string | null;
  is_in_grace_period?: boolean;
  cancellation_reason?: string | null;
}

export interface NonSubscription {
  purchase_id?: string;
  store?: string;
  store_product_id?: string;
  store_base_plan_id?: string | null;
  store_transaction_id?: string;
  store_original_transaction_id?: string;
  purchased_at?: string;
  environment?: string;
  is_refund?: boolean;
  is_consumable?: boolean;
}

export interface Profile {
  app_id?: string;
  profile_id?: string;
  customer_user_id?: string | null;
  total_revenue_usd?: number;
  segment_hash?: string;
  timestamp?: number;
  custom_attributes?: CustomAttribute[];
  access_levels?: AccessLevel[];
  subscriptions?: Subscription[];
  non_subscriptions?: NonSubscription[];
}

export interface ProfileResponse {
  data: Profile;
}

export interface PaywallProductOffer {
  product_offer_id?: string;
  title?: string;
}

export interface PaywallProduct {
  product_id?: string;
  title?: string;
  product_set?: string;
  offer?: PaywallProductOffer | null;
}

export interface RemoteConfig {
  locale: string;
  data: string;
}

export interface Paywall {
  title?: string;
  paywall_id?: string;
  use_paywall_builder?: boolean;
  use_paywall_builder_legacy?: boolean;
  updated_at?: string;
  created_at?: string;
  state?: string;
  is_deleted?: boolean;
  web_purchase_url?: string | null;
  products?: PaywallProduct[];
  remote_configs?: RemoteConfig[];
  main_screenshot?: { image_id?: number; url?: string } | null;
}

export interface Pagination {
  count: number;
  page: number;
  pages: number;
}

export interface PaywallListResponse {
  data: Paywall[];
  meta: { pagination: Pagination };
}

export interface IntegrationIdentifiers {
  [key: string]: string | null | undefined;
}

export interface RefundSaverSettingsResponse {
  profile_id?: string;
  settings?: {
    consent?: boolean;
    custom_preference?: string;
  };
}

// --- Web API ---

export interface WebPaywallProduct {
  title?: string;
  is_consumable?: boolean;
  adapty_product_id?: string;
  vendor_product_id?: string;
  introductory_offer_eligibility?: boolean;
  promotional_offer_eligibility?: boolean;
  base_plan_id?: string | null;
  offer?: Offer | null;
}

export interface WebPaywallResponse {
  placement_id?: string;
  variation_id?: string;
  paywall_id?: string;
  ab_test_name?: string;
  paywall_name?: string;
  products?: WebPaywallProduct[];
  remote_config?: { lang?: string; data?: string } | null;
}
