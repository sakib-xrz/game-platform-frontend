export type AdminRole = "dev_super_admin" | "super_admin" | "game_operator" | "finance_operator" | "support" | "auditor";

export type AdminIdentity = {
  id: string;
  email: string;
  display_name: string;
  role: AdminRole;
  status: "active" | "locked" | "disabled";
  force_password_change: boolean;
  platform_app_id?: string | null;
  platform_app?: {
    id: string;
    app_name: string;
    package_name: string;
  } | null;
};

export type AdminSession = {
  authenticated: true;
  actorId: string;
  identity: AdminIdentity;
};

export type AdminRuntime = {
  id: string;
  game_id: string;
  current_round_id: string | null;
  active_config_version_id: string | null;
  status: "stopped" | "running" | "paused" | "degraded" | string;
  last_round_number: string;
  revision: string;
  updated_at: string;
  created_at: string;
  current_round: AdminRound | null;
  active_config_version: AdminConfigVersion | null;
};

export type AdminRound = {
  id: string;
  game_id: string;
  round_number: string;
  config_version_id: string;
  status: string;
  betting_started_at: string | null;
  betting_ends_at: string | null;
  locked_at: string | null;
  result_generated_at: string | null;
  drawing_started_at: string | null;
  result_reveal_at: string | null;
  settlement_started_at: string | null;
  settled_at: string | null;
  closed_at: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  created_at: string;
  updated_at: string;
};

export type AdminOption = {
  id?: string;
  config_version_id?: string;
  code: string;
  name: string;
  image_url: string | null;
  asset_id?: string | null;
  display_order: number;
  payout_numerator: string;
  payout_denominator: string;
  probability_weight: string;
  is_enabled: boolean;
};

export type AdminChipValue = {
  id?: string;
  config_version_id?: string;
  amount: string;
  display_order: number;
  is_enabled: boolean;
};

export type AdminConfigVersion = {
  id: string;
  game_id: string;
  version: number;
  status: "draft" | "review_pending" | "published" | "retired" | string;
  betting_duration_ms: number;
  lock_duration_ms: number;
  drawing_duration_ms: number;
  result_duration_ms: number;
  min_bet: string;
  max_single_bet: string;
  max_round_bet: string;
  created_by: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  retired_at: string | null;
  options: AdminOption[];
  chip_values: AdminChipValue[];
};

export type CreateAdminConfigInput = {
  betting_duration_ms: number;
  lock_duration_ms: number;
  drawing_duration_ms: number;
  result_duration_ms: number;
  min_bet: string;
  max_single_bet: string;
  max_round_bet: string;
  notes?: string;
  options: AdminOption[];
  chip_values: AdminChipValue[];
};

export type TeenPattiAdminOption = {
  id?: string;
  config_version_id?: string;
  code: string;
  name: string;
  image_url: string | null;
  asset_id?: string | null;
  display_order: number;
  is_enabled: boolean;
};

export type TeenPattiAdminConfigVersion = {
  id: string;
  game_id: string;
  version: number;
  status: "draft" | "review_pending" | "published" | "retired" | string;
  betting_duration_ms: number;
  lock_duration_ms: number;
  drawing_duration_ms: number;
  result_duration_ms: number;
  min_bet: string;
  max_single_bet: string;
  max_round_bet: string;
  rake_bps: number;
  winner_payout_bps?: number;
  created_by: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  published_at: string | null;
  retired_at: string | null;
  options: TeenPattiAdminOption[];
  chip_values: AdminChipValue[];
};

export type CreateTeenPattiAdminConfigInput = {
  betting_duration_ms: number;
  lock_duration_ms: number;
  drawing_duration_ms: number;
  result_duration_ms: number;
  min_bet: string;
  max_single_bet: string;
  max_round_bet: string;
  rake_bps: number;
  /** Winner payout in bps of stake (20000 = 2.00x). */
  winner_payout_bps: number;
  notes?: string;
  options: TeenPattiAdminOption[];
  chip_values: AdminChipValue[];
};

export type TeenPattiConfigValidationPreview = {
  valid: boolean;
  failures: Array<{ field: string; message: string }>;
  rake_bps: number;
  decks: string[];
};

export type AdminError = { message?: string; errors?: string[]; code?: string; fields?: Record<string, string[]>; request_id?: string };
export type AdminPaged<T> = T[];
export type AdminPageMeta = { page: number; limit: number; total: number };
export type AdminPagedResult<T> = { data: T[]; meta: AdminPageMeta };
export type AdminApprovalDecision = {
  id: string;
  request_id: string;
  admin_user_id: string;
  decision: "approve" | "reject" | string;
  reason: string | null;
  created_at: string;
};

export type AdminApproval = {
  id: string;
  action_type: string;
  target_type: string;
  target_id: string | null;
  payload: Record<string, unknown>;
  payload_hash: string;
  requested_by_admin_id: string;
  status: "pending" | "approved" | "rejected" | "expired" | "applied" | string;
  required_approvals: number;
  idempotency_key: string;
  expires_at: string;
  applied_at: string | null;
  execution_error: string | null;
  created_at: string;
  updated_at: string;
  decisions: AdminApprovalDecision[];
};

export type AdminAuditLog = {
  id: string;
  actor_type: string;
  actor_id: string | null;
  admin_user_id: string | null;
  actor_role: AdminRole | null;
  outcome: string | null;
  approval_request_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  old_values: unknown;
  new_values: unknown;
  ip_address: string | null;
  user_agent: string | null;
  request_id: string | null;
  created_at: string;
};

export type AdminRoundCounts = {
  bets: number;
  settlements: number;
  payouts: number;
  refunds: number;
};

export type AdminWinningOption = {
  id: string;
  code: string;
  name: string;
  image_url?: string | null;
};

export type AdminRoundResult = {
  id: string;
  algorithm_version: string;
  entropy_digest?: string;
  audit_hash: string;
  generated_at: string;
  revealed_at: string | null;
  /** Null for a special round (Greedy Salad/Pizza, Monk Wheel FRUITS/JACKPOT). */
  winning_option: AdminWinningOption | null;
  /** Set for a special round. */
  special_type?: string | null;
};

export type AdminRoundSummary = Omit<AdminRound, "game_id" | "config_version_id"> & {
  config_version: { id: string; version: number };
  result: AdminRoundResult | null;
  _count: AdminRoundCounts;
};

export type AdminRoundDetailRecord = AdminRound & {
  config_version: AdminConfigVersion;
  result: AdminRoundResult | null;
  _count: AdminRoundCounts;
};

export type AdminRoundFinancials = {
  bet_count: number;
  total_bet_amount: string;
  payout_users: number;
  total_payout: string;
  total_winning_stake: string;
  refund_users: number;
  total_refunded: string;
};

export type AdminRoundOutcome = {
  outcome: "win" | "loss" | "refunded" | string;
  _count: { _all: number };
  _sum: { payout_amount: string | null };
};

export type AdminRoundDetail = {
  round: AdminRoundDetailRecord;
  financials: AdminRoundFinancials;
  outcomes: AdminRoundOutcome[];
};

export type AdminRoundBet = {
  id: string;
  user_id: string;
  amount: string;
  accepted_at: string;
  client_request_id: string;
  payout_numerator: string;
  payout_denominator: string;
  option: AdminWinningOption;
  settlement: {
    outcome: "win" | "loss" | "refunded" | string;
    payout_amount: string;
    settled_at: string;
  } | null;
};

export type AdminRoundVerification = {
  verified: boolean;
  round_id: string;
  result_id: string;
  algorithm_version: string;
  generated_at: string;
  revealed_at: string | null;
  winning_option: Omit<AdminWinningOption, "image_url">;
  audit_hash?: string;
  expected_hash?: string;
};

export type AdminWalletLedger = {
  id: string;
  wallet_id: string;
  user_id: string;
  game_id: string | null;
  type: string;
  amount: string;
  balance_before: string;
  balance_after: string;
  reference_type: string | null;
  reference_id: string | null;
  idempotency_key: string | null;
  metadata: unknown;
  created_at: string;
};

export type AdminPlayerBet = {
  id: string;
  round_id: string;
  amount: string;
  accepted_at: string;
  option: Omit<AdminWinningOption, "id">;
  settlement: AdminRoundBet["settlement"];
};

export type AdminPlayerSummary = {
  user_id: string;
  wallet: {
    id: string;
    user_id: string;
    currency_id: string;
    balance: string;
    version: number;
    created_at: string;
    updated_at: string;
    currency: {
      id: string;
      code: string;
      name: string;
      symbol: string | null;
      is_active: boolean;
      created_at: string;
      updated_at: string;
    };
  };
  totals: {
    bet_count: number;
    total_bet_amount: string;
    total_payout: string;
    total_refunded: string;
  };
  ledger: AdminWalletLedger[];
  bets: AdminPlayerBet[];
};

export type AdminAsset = {
  id: string;
  object_key: string;
  content_type: string;
  byte_size: number;
  checksum_sha256: string;
  status: string;
  cdn_url: string | null;
};

export type AdminUserRecord = AdminIdentity & {
  failed_login_count: number;
  locked_until: string | null;
  password_changed_at: string | null;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
};

export type AdminSessionRecord = {
  id: string;
  created_at: string;
  last_seen_at: string;
  idle_expires_at: string;
  absolute_expires_at: string;
  ip_address: string | null;
  user_agent: string | null;
};

export type OpsAlert = {
  id: string;
  code: string;
  severity: "info" | "warning" | "critical";
  status: "open" | "acknowledged" | "resolved";
  message: string;
  source: string;
  metadata?: Record<string, unknown> | null;
  first_seen_at: string;
  last_seen_at: string;
  acknowledged_at?: string | null;
  resolved_at?: string | null;
};

export type WalletAdjustmentInput = {
  user_id: string;
  direction: "credit" | "debit";
  amount: string;
  ticket_reference: string;
  reason: string;
  approval_id?: string;
};

export type WalletAdjustmentResult = {
  status: "pending_approval" | "applied";
  approval_id?: string;
  expires_at?: string;
  wallet?: { id: string; balance: string; version: number };
  ledger?: AdminWalletLedger;
  /** Host-app wallet: not_needed (local wallet), confirmed (host changed too) or pending (being delivered). */
  host_sync?: "not_needed" | "confirmed" | "pending";
  host_app_name?: string;
};

export type AdminWalletSearchItem = {
  id: string;
  user_id: string;
  balance: string;
  version: number;
  created_at: string;
  updated_at: string;
  currency: { code: string; name: string; symbol: string | null };
  /** The platform player behind this wallet; null for wallets without one. */
  player: { display_name: string | null; external_user_id: string; app_id: string | null; app_name: string | null; wallet_mode: string | null } | null;
};

export type PlatformAppRecord = {
  id: string;
  app_name: string;
  app_key?: string | null;
  package_name: string;
  sha_key: string;
  signing_secret_preview: string;
  has_rotated_signing_secret: boolean;
  signing_secret?: string;
  wallet_mode?: "local" | "seamless";
  wallet_base_url?: string | null;
  player_token_secret?: string | null;
  allowed_origins?: string | null;
  status: "active" | "disabled";
  created_by_admin_id: string | null;
  created_at: string;
  updated_at: string;
};

export type CreatePlatformAppInput = {
  app_name: string;
  app_key?: string | null;
  package_name: string;
  sha_key: string;
  wallet_mode?: "local" | "seamless";
  wallet_base_url?: string | null;
  player_token_secret?: string | null;
  allowed_origins?: string | null;
  status?: "active" | "disabled";
};

export type UpdatePlatformAppInput = Partial<CreatePlatformAppInput>;

export type PlatformUserRecord = {
  id: string;
  platform_app_id: string;
  app_name: string;
  package_name: string;
  external_user_id: string;
  email: string;
  display_name: string;
  photo_url: string | null;
  status: "active" | "disabled";
  balance: string;
  currency: string;
  created_at: string;
  updated_at: string;
};

export type PlatformUserLedgerEntry = {
  id: string;
  type: "deposit" | "withdrawal";
  ledger_type: string;
  amount: string;
  balance_before: string;
  balance_after: string;
  client_request_id: string | null;
  metadata: unknown;
  created_at: string;
};

export type PlatformAppFilterOption = {
  id: string;
  app_name: string;
  package_name: string;
  status: "active" | "disabled";
};

export type AnalyticsOverview = {
  timezone: string;
  window: { from_date: string; to_date: string };
  /** Rolled-up data includes everything created up to this instant. */
  data_as_of: string | null;
  /** True while historical data is still being rolled up (or the worker is not running). */
  data_catching_up: boolean;
  summary: {
    sales: string;
    points_converted: string;
    profit: string;
    accepted_stake: string;
    refunded_stake: string;
    payout: string;
    withdrawals: string;
    deposit_count: number;
    withdrawal_count: number;
    human_players: number;
    human_losers: number;
  };
  by_game: Array<{
    game_code: string;
    game_name: string;
    sales: string;
    accepted_stake: string;
    refunded_stake: string;
    payout: string;
    profit: string;
  }>;
  monthly_series: Array<{
    month: string;
    sales: string;
    points_converted: string;
    withdrawals: string;
    accepted_stake: string;
    refunded_stake: string;
    payout: string;
    profit: string;
  }>;
};

export type AnalyticsUserRow = {
  platform_user_id: string;
  external_user_id: string;
  email: string;
  display_name: string;
  app_name: string;
  package_name: string;
  balance: string;
  coins_added: string;
  won: string;
  lost: string;
  company_profit: string;
  bet_total: string;
  refunded: string;
  net_result: string;
};

export type AnalyticsUserDetail = {
  user: {
    platform_user_id: string;
    external_user_id: string;
    email: string;
    display_name: string;
    photo_url: string | null;
    created_at: string;
    app_name: string;
    package_name: string;
    platform_app_id: string;
  };
  window: { from: string; to: string };
  summary: {
    balance: string;
    coins_added: string;
    won: string;
    lost: string;
    company_profit: string;
    bet_total: string;
    refunded: string;
    net_result: string;
  };
  by_game: Array<{
    game_code: string;
    game_name: string;
    bet_count: number;
    bet_total: string;
    payout_total: string;
    company_profit: string;
  }>;
  game_records: {
    items: Array<{
      game_code: string;
      game_name: string;
      bet_id: string;
      round_id: string;
      amount: string;
      option_code: string;
      option_name: string;
      outcome: string | null;
      payout_amount: string;
      created_at: string;
    }>;
    total: number;
    page: number;
    limit: number;
  };
};

export type HouseProfitGameCode = "default" | "greedy" | "greedy-classic" | "lucky-77" | "teen-patti";
export type HouseProfitPeriod = "daily" | "weekly" | "monthly";
export type HouseProfitGameStatus = "meeting_target" | "below_target" | "losing" | "no_bets" | "plan_running";
export type ConfigSource = "game" | "default" | "built_in";

export type HouseProfitOverview = {
  period: HouseProfitPeriod;
  business_date: string;
  summary: {
    house_profit: string;
    house_kept_pct: number;
    total_wagered: string;
    total_paid_out: string;
    paid_back_pct: number;
    total_players: number;
    total_bets: number;
    target_status: Record<HouseProfitGameStatus, number>;
  };
  games: Array<{
    game_code: Exclude<HouseProfitGameCode, "default">;
    players: number;
    bets: number;
    wagered: string;
    paid_out: string;
    paid_back_pct: number;
    house_kept_pct: number;
    house_profit: string;
    target_pct: number;
    config_source: ConfigSource;
    status: HouseProfitGameStatus;
  }>;
  daily_chart: Array<{
    date: string;
    wagered: string;
    paid_out: string;
    house_profit: string;
    house_kept_pct: number;
    bets: number;
    players: number;
    is_profit: boolean;
  }>;
};

/** Every editable house-profit setting (coins are strings). */
export type HouseProfitSettings = {
  target_house_profit_pct: number;
  target_player_rtp_pct: number;
  max_daily_loss_coins: string;
  give_back_lost_pct: number;
  give_back_window_days: number;
  big_wins_mode: "careful" | "balanced" | "open";
  weekly_guarantee_enabled: boolean;
  min_weekly_profit_pct: number;
  anti_profit_exit_enabled: boolean;
  round_payout_cap_pct_of_daily_loss: number;
  weekly_recovery_payout_cap_pct: number;
  weekly_min_wagered_coins: string;
  rtp_floor_pct: number;
  rtp_ceiling_pct: number;
  give_back_rtp_ceiling_pct: number;
  /** fair = game's own odds tilted to the player RTP; steered = the old profit engine. */
  outcome_mode: "fair" | "steered";
};

export type HouseProfitConfig = {
  game_code: HouseProfitGameCode;
  source: ConfigSource;
  inherited: boolean;
  updated_at: string | null;
  config: HouseProfitSettings;
};

/** Super admin changes apply immediately; others wait for approval. */
export type HouseProfitChangeResult = PendingApprovalResult | (HouseProfitConfig & { status: "applied" });

export type PendingApprovalResult = {
  status: "pending_approval";
  approval_id: string;
  game_code: HouseProfitGameCode;
  expires_at: string;
};

export type HouseProfitHistoryEntry = {
  id: string;
  action: string;
  actor_role: AdminRole | null;
  approval_request_id: string | null;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  created_at: string;
  admin_user: { id: string; email: string; display_name: string | null } | null;
};

export type SteeringMode =
  | "BALANCE_RTP"
  | "CIRCUIT_BREAKER_EMERGENCY"
  | "WEEKLY_GUARANTEE_RECOVERY"
  | "ANTI_PROFIT_EXIT_BLOCKED"
  | "GIVE_BACK_BOOST"
  | "TARGET_60_40_ENFORCED"
  | "NATURAL_BALANCED"
  | "OUTCOME_PLAN"
  | "FAIR_RTP";

export type HouseProfitLive = {
  business_date: string;
  live_available: boolean;
  games: Array<{
    game_code: Exclude<HouseProfitGameCode, "default">;
    last: {
      mode: SteeringMode | null;
      reason: string | null;
      target_human_win_rate: number | null;
      max_allowed_human_payout: string | null;
      decided_at: string | null;
    } | null;
    modes_today: Partial<Record<SteeringMode, number>>;
  }>;
};

export type PlayableGameCode = Exclude<HouseProfitGameCode, "default">;
export type OutcomePlanDirection = "profit" | "loss";

/** What the admin asks for; coins are strings. */
export type OutcomePlanRequest = {
  direction: OutcomePlanDirection;
  target_pct: number;
  duration_hours: number | null;
  games: Array<{ game_code: PlayableGameCode; loss_budget_coins: string | null }>;
};

export type OutcomePlanReminderCode =
  | "WORKER_NOT_READY"
  | "BOT_POLICY_OFF"
  | "PLAN_RUNNING"
  | "UNSAFE_PAYOUTS"
  | "DAILY_LIMIT_USED"
  | "ROUND_CAP_LOW"
  | "DAILY_LIMIT_BELOW_BUDGET"
  | "WIN_TARGETS_ACTIVE"
  | "WEEKLY_GUARANTEE"
  | "RTP_LIMITS"
  | "ANTI_PROFIT"
  | "GIVE_BACK"
  | "COOLING_AND_JACKPOT"
  | "AFTER_NORMAL_TARGET"
  | "AFTER_RECOVERY"
  | "AFTER_ANTI_PROFIT"
  | "AFTER_GIVE_BACK";

/** One setting to change, and the value that resolves a reminder. */
export type SuggestedChange = {
  target: "house_profit" | "bot_policy";
  field: string;
  current: string | number | boolean;
  /** null = the admin's own choice. */
  suggested: string | number | boolean | null;
  /** A higher value works too. */
  at_least: boolean;
};

export type OutcomePlanReminder = {
  code: OutcomePlanReminderCode;
  level: "blocker" | "warning" | "handled" | "after";
  game_code: PlayableGameCode;
  values: Record<string, string | number>;
  fix: "house_profit" | "bot_policy" | "win_targets" | null;
  /** Every setting that has to change. Missing from older servers. */
  changes?: SuggestedChange[];
};

export type OutcomePlanPreview = {
  fingerprint: string;
  can_start: boolean;
  starts_at: string;
  ends_at: string | null;
  total_budget: string;
  reminders: OutcomePlanReminder[];
};

export type OutcomePlan = {
  id: string;
  group_id: string;
  game_code: PlayableGameCode;
  direction: OutcomePlanDirection;
  target_pct: number;
  loss_budget_coins: string | null;
  budget_left: string | null;
  starts_at: string;
  ends_at: string | null;
  state: "scheduled" | "running" | "completed" | "stopped";
  end_reason: "time" | "budget" | "admin" | null;
  ended_at: string | null;
  reason: string;
  created_at: string;
  totals: {
    wagered: string;
    paid_out: string;
    rounds: number;
    unreachable_rounds: number;
    limited_rounds: number;
    house_profit: string;
    house_kept_pct: number | null;
  };
};

export type OutcomePlanList = {
  now: string;
  first_start: string;
  games: Array<{
    game_code: PlayableGameCode;
    normal_target_pct: number;
    plan: OutcomePlan | null;
    reminders: OutcomePlanReminder[];
  }>;
  history: OutcomePlan[];
};

export type BotPolicySettings = {
  enabled: boolean;
  target_human_win_rate: number;
  min_bots_per_round: number;
  max_bots_per_round: number;
  min_human_bets_before_bias: number;
  max_human_payout_per_round: string;
  win_streak_trigger: number;
  cooling_rounds_after_streak: number;
  cooling_rounds_after_big_win: number;
  cooling_rounds_after_jackpot: number;
  jackpot_cooldown_rounds: number;
  jackpot_multiplier_threshold: number;
  high_jackpot_allow_rate: number;
  mid_jackpot_allow_rate: number;
};

export type BotPolicyConfig = {
  game_code: HouseProfitGameCode;
  source: ConfigSource;
  inherited: boolean;
  updated_at: string | null;
  policy: BotPolicySettings;
};

export type PlayerRiskState = {
  user_id: string;
  has_history: boolean;
  cooling_remaining: number;
  win_streak: number;
  jackpot_cooldown_remaining: number;
  lifetime_wagered: string;
  lifetime_payout: string;
  lifetime_net_profit: string;
  window_days: number;
  window_net_profit: string;
  is_lifetime_profitable: boolean;
  is_net_loser: boolean;
  updated_at: string | null;
};



export type GameSlug = "greedy" | "greedy-classic" | "lucky-77" | "teen-patti";

export type AdminOpsAlert = {
  id: string;
  code: string;
  severity: "info" | "warning" | "critical";
  status: "open" | "acknowledged" | "resolved";
  message: string;
  source: string;
  metadata: Record<string, unknown> | null;
  first_seen_at: string;
  last_seen_at: string;
};

export type DataPurgeKind = "round" | "bet";
export type DataPurgeMode = "records_only" | "reverse_coins";

export type DataPurgePreview = {
  kind: DataPurgeKind;
  target_id: string;
  game: string;
  game_name: string;
  round_id: string;
  round_number: string;
  round_status: string;
  round_started_at: string;
  bet_count: number;
  bot_bet_count: number;
  totals: { stake: string; payout: string; refund: string; company_profit: string };
  players: Array<{
    user_id: string;
    display_name: string | null;
    external_user_id: string | null;
    app_name: string | null;
    bets: number;
    stake: string;
    payout: string;
    refund: string;
    /** Coins the player gets (+) or gives back (−) when coins are reversed. */
    reversal: string;
    balance: string;
    balance_after_reversal: string;
  }>;
  blocked_players: string[];
  /** False while dashboard totals have not yet counted these records. */
  ready: boolean;
};

export type DataPurgeResult = {
  status: "deleted";
  kind: DataPurgeKind;
  target_id: string;
  game: string;
  round_number: string;
  bet_count: number;
  reversed_players: number;
  host_pending: number;
};

export type WinTargetGame = "all" | "greedy" | "greedy-classic" | "lucky-77" | "teen-patti";

/** Admin target: let one player win back this many coins (net) in coming rounds. */
export type PlayerWinTarget = {
  id: string;
  user_id: string;
  game_code: WinTargetGame;
  target_coins: string;
  /** Net coins won since the target started (payout − stake); can be negative. */
  won_coins: string;
  remaining: string;
  win_chance_pct: number;
  status: "active" | "completed" | "cancelled";
  reason: string;
  rounds_played: number;
  rounds_won: number;
  created_at: string;
  ended_at: string | null;
  display_name: string | null;
  external_user_id: string | null;
  app_name: string | null;
  created_by: string | null;
};

export type WinStyle = "frequent_small" | "balanced" | "rare_big";

/** Balance system settings (bigints arrive as strings). */
export type PacingMode = "daily_margin" | "monthly_target";

export type HouseBalanceSettings = {
  enabled: boolean;
  pacing_mode: PacingMode;
  target_margin_pct: number;
  use_round_cap: boolean;
  monthly_profit_target_coins: string;
  monthly_target_day: number;
  max_user_monthly_profit_coins: string;
  rtp_min_pct: number;
  rtp_max_pct: number;
  rtp_override_pct: number | null;
  global_daily_loss_limit_coins: string;
  month_floor_coins: string;
  win_style: WinStyle;
};

export type TopProfitablePlayerRow = {
  user_id: string;
  display_name: string | null;
  external_user_id: string | null;
  app_name: string | null;
  month_net: string;
  lifetime_net: string;
  small_wins_only: boolean;
  tier: "normal" | "paced" | "micro";
  max_net_win_per_round: string | null;
};

export type HouseBalanceDashboard = {
  config: HouseBalanceSettings;
  updated_at: string | null;
  defaults: HouseBalanceSettings;
  month: {
    business_date: string;
    month_start: string;
    days_in_month: number;
    days_elapsed: number;
    wagered: string;
    paid_out: string;
    profit: string;
    rtp_pct: number | null;
    today_profit: string;
    avg_daily_wager: string;
    target: string;
  };
  pacing: {
    rtp_pct: number;
    raw_rtp_pct: number;
    pace_profit: string;
    ahead_by: string;
    expected_remaining_wager: string;
    target_days: number;
    remaining_target_days: number;
    target_reached: boolean;
    rtp_in_use_pct: number;
    mode_rtp_pct: number;
  };
  today: {
    wagered: string;
    paid_out: string;
    profit: string;
    actual_rtp_pct: number | null;
    day_fraction_done: number;
    paced_rtp_pct: number;
    raw_rtp_pct: number;
    base_rtp_pct: number;
    target_paid_out: string;
    owed_to_players: string;
  };
  limits: {
    global_loss_room: string;
    today_loss_used: string;
    games: Array<{
      game_code: Exclude<HouseProfitGameCode, "default">;
      max_round_bet: string;
      worst_single_win: string;
      worst_single_net_win: string;
      round_payout_cap: string;
      game_daily_loss_limit: string;
    }>;
  };
  players: {
    last_7_days: { players: number; ahead: number };
    last_30_days: { players: number; ahead: number };
    today: { players: number; ahead: number };
    daily: Array<{ date: string; new_players: number; returning_players: number; players: number; ahead: number }>;
  };
  top_profitable_players?: TopProfitablePlayerRow[];
  chart: Array<{ date: string; wagered: string; profit: string; rtp_pct: number | null; cumulative_profit: string; pace_profit: string }>;
  last_decisions: Array<{ game_code: Exclude<HouseProfitGameCode, "default">; mode: string | null; reason: string | null; decided_at: string | null }>;
};

/** Special rounds (Greedy Salad/Pizza, Monk Wheel FRUITS/JACKPOT). */
export type SpecialRoundGame = "greedy" | "greedy-classic";

export type SpecialRoundTypeInput = {
  special_type: string;
  expected_per_day: number;
  option_codes: string[];
};

export type SpecialRoundGroupOption = {
  option_id: string;
  code: string;
  name: string;
  multiplier: string;
  added_rtp_pct: number;
  warning: boolean;
};

export type SpecialRoundTypeDescription = {
  special_type: string;
  label: string;
  label_bn: string;
  side: "left" | "right";
  expected_per_day: number;
  option_codes: string[];
  probability_ppb: number;
  per_round_pct: number;
  one_in_rounds: number | null;
  group: SpecialRoundGroupOption[];
  max_added_rtp_pct: number;
  warning: boolean;
};

export type SpecialRoundMoney = { settled_rounds: number; wagered: string; paid_out: string; house_profit: string };

export type SpecialRoundTypeStatus = SpecialRoundTypeDescription & {
  is_default: boolean;
  updated_at: string | null;
  fired_today: number;
  fired_yesterday: number;
  fired_today_rounds: Array<{ round_id: string; round_number: string; created_at: string; manual: boolean }>;
  money_today: SpecialRoundMoney;
  money_yesterday: SpecialRoundMoney;
};

export type SpecialRoundGlobalSwitch = { enabled: boolean; updated_at: string | null; updated_by: string | null };

export type SpecialRoundOverview = {
  game_code: SpecialRoundGame;
  /** Central switch for all games; false = no special rounds anywhere. */
  global_enabled?: boolean;
  rounds_per_day: number;
  cycle_ms: number;
  cycle_source: "observed" | "config";
  limits: { max_expected_per_day: number; rtp_warning_pct: number; max_real_players_limit?: number; max_specials_per_day_limit?: number };
  /** Specials (all types) already drawn today. */
  fired_today_total?: number;
  /** Special rounds are drawn only when at most this many real players bet in the round. */
  player_limit?: { max_real_players: number; max_specials_per_day?: number; is_default: boolean; updated_at: string | null; updated_by: string | null };
  manual_trigger_enabled: boolean;
  pending_manual_triggers: Array<{ id: string; special_type: string; created_at: string }>;
  options: Array<{ id: string; code: string; name: string; display_order: number; multiplier: string }>;
  types: SpecialRoundTypeStatus[];
};

export type SpecialRoundPreview = {
  valid: boolean;
  errors: string[];
  notes: string[];
  rounds_per_day: number;
  before: SpecialRoundTypeDescription[];
  after: SpecialRoundTypeDescription[];
  applies_from: "next_round";
};
