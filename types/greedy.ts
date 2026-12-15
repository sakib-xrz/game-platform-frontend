export type GameStatus = "active" | "inactive" | "maintenance" | string;
export type RuntimeStatus = "running" | "stopped" | "paused" | string;

export type RoundStatus =
  | "betting_open"
  | "betting_locked"
  | "result_ready"
  | "drawing"
  | "result_revealed"
  | "settling"
  | "settled"
  | "closed"
  | "cancelled"
  | string;

export type PublicOption = {
  id: string;
  code: string;
  name: string;
  image_url: string | null;
  display_order: number;
  payout_numerator: string;
  payout_denominator: string;
  /** Player-facing label from the API, e.g. "8x". */
  payout_multiplier?: string;
  is_enabled?: boolean;
};

export type WinningOption = Pick<
  PublicOption,
  | "id"
  | "code"
  | "name"
  | "image_url"
  | "payout_numerator"
  | "payout_denominator"
  | "payout_multiplier"
>;

export type PlayerIdentity = {
  user_id: string;
  display_name: string | null;
  avatar_url: string | null;
};

/** One permanent, server-aggregated row per option and player. */
export type PublicBetAggregate = PlayerIdentity & {
  round_id: string;
  option_id: string;
  total_amount: string;
  bet_count: number;
  first_bet_at: string;
  last_bet_at: string;
};

export type TopWinner = PlayerIdentity & {
  rank: number;
  winning_stake: string;
  total_payout: string;
  bet_count: number;
  first_bet_at: string;
};

export type ChipValue = {
  id: string;
  amount: string;
  display_order: number;
  is_enabled?: boolean;
};

export type GreedyConfig = {
  id: string;
  version: number;
  betting_duration_ms: number;
  lock_duration_ms: number;
  drawing_duration_ms: number;
  result_duration_ms: number;
  min_bet: string;
  max_single_bet: string;
  max_round_bet: string;
  options: PublicOption[];
  chip_values: ChipValue[];
};

/** A special round: the draw lands on a corner label and the whole group wins. */
export type SpecialResult = {
  type: string;
  label: string;
  side: "left" | "right";
  /** Every option in the winning group (each pays its own multiplier). */
  winning_option_ids: string[];
};

export type RoundResult = {
  id?: string;
  round_id: string;
  algorithm_version?: string;
  generated_at?: string;
  revealed_at: string | null;
  winning_option: PublicOption;
  /** Lucky 77 uses the exact revealed wheel segment for deterministic motion. */
  winning_slot_index?: number;
  /** Greedy / Greedy Classic: 0-based option index the draw highlight lands on. */
  winning_option_index?: number;
  /** Set for a special round; winning_option is then the special's label. */
  special?: SpecialResult | null;
  top_winners: TopWinner[];
};

export type SnapshotRound = {
  id: string;
  config_version_id: string;
  round_number: string;
  /** 1-based round number within the round's Asia/Dhaka calendar day. */
  daily_round_number?: number;
  status: RoundStatus;
  /** Monotonic server phase sequence within a round. */
  phase_seq?: number;
  betting_duration_ms: number;
  lock_duration_ms: number;
  drawing_duration_ms: number;
  result_duration_ms: number;
  min_bet: string;
  max_single_bet: string;
  max_round_bet: string;
  betting_started_at: string | null;
  betting_ends_at: string | null;
  locked_at?: string | null;
  lock_ends_at?: string | null;
  drawing_started_at: string | null;
  result_reveal_at: string | null;
  result_ends_at?: string | null;
  options: PublicOption[];
  chip_values: ChipValue[];
  bettors: PublicBetAggregate[];
  /** Published from drawing onward so the highlight can land on the winner. */
  winning_option_index?: number | null;
  /** Lucky 77: published from drawing onward so the wheel can land on the slot. */
  winning_slot_index?: number | null;
  /** Special round, published from drawing onward (like the stop index). */
  special?: SpecialResult | null;
  result: RoundResult | null;
};

export type WalletCurrency = {
  id: string;
  code: string;
  name: string;
  symbol: string | null;
  is_active: boolean;
};

export type Wallet = {
  id: string;
  user_id: string;
  currency_id: string;
  balance: string;
  version: number;
  created_at: string;
  updated_at: string;
  currency: WalletCurrency;
};

export type BetSettlement = {
  outcome: string;
  payout_amount: string;
  settled_at: string | null;
};

export type PlayerBet = {
  id: string;
  round_id: string;
  amount: string;
  accepted_at: string;
  option: PublicOption;
  settlement: BetSettlement | null;
};

export type RecentRound = {
  id: string;
  round_number: string;
  status: RoundStatus;
  result_reveal_at: string | null;
  closed_at: string | null;
  result: RoundResult | null;
};

export type BettingBlockedInfo = {
  code: string;
  reason: string;
} | null;

export type GreedySnapshot = {
  server_time: string;
  game: {
    code: string;
    name: string;
    status: GameStatus;
  };
  runtime: {
    status: RuntimeStatus;
    revision: string;
  };
  /** Non-null when betting is known to be disabled/locked for this player. */
  betting_blocked?: BettingBlockedInfo;
  /** Present for fixed-layout wheel games such as Lucky 77. */
  slot_map?: string[];
  active_config: GreedyConfig;
  round: SnapshotRound | null;
  wallet: Wallet;
  my_bets: PlayerBet[];
  recent_history: RecentRound[];
};

export type BetRequest = {
  round_id: string;
  option_id: string;
  amount: string;
  client_request_id: string;
};

export type BetResponse = {
  bet_id: string;
  round_id: string;
  option_id: string;
  amount: string;
  client_request_id: string;
  wallet_balance: string;
  wallet_version: number;
  accepted_at: string;
};

export type BetAcceptedEvent = BetResponse & { event_id: string };

export type PublicBetPlacedEvent = {
  event_id: string;
  bet_id: string;
  round_id: string;
  option_id: string;
  amount: string;
  accepted_at: string;
  total_amount: string;
  bet_count: number;
  first_bet_at: string;
  last_bet_at: string;
  bettor: PlayerIdentity;
};

export type SocketEnvelope = { event_id?: string } & Record<string, unknown>;

export type RoundOpenedEvent = {
  event_id: string;
  round_id: string;
  round_number: string;
  daily_round_number?: number;
  phase_seq?: number;
  betting_started_at: string;
  betting_ends_at: string;
  options: PublicOption[];
  chip_values: ChipValue[];
};

export type RoundLockedEvent = {
  event_id: string;
  round_id: string;
  round_number?: string;
  phase_seq?: number;
  locked_at: string;
  lock_ends_at?: string;
};

export type RoundDrawingEvent = {
  event_id: string;
  round_id: string;
  round_number?: string;
  phase_seq?: number;
  drawing_started_at: string;
  result_reveal_at: string;
  winning_option_index?: number;
  /** Lucky 77: stop slot for wheel deceleration (winner identity still withheld). */
  winning_slot_index?: number;
  special?: SpecialResult | null;
};

export type RoundResultEvent = {
  event_id: string;
  round_id: string;
  round_number?: string;
  phase_seq?: number;
  winning_option: WinningOption;
  winning_slot_index?: number;
  winning_option_index?: number | null;
  special?: SpecialResult | null;
  revealed_at: string;
  result_ends_at?: string;
  top_winners: TopWinner[];
};

export type RoundClosedEvent = {
  event_id?: string;
  round_id: string;
  round_number?: string;
  phase_seq?: number;
  closed_at?: string;
};

export type WalletBalanceEvent = {
  event_id: string;
  wallet_id: string;
  balance: string;
  wallet_version: number;
  reason: "greedy_bet" | "greedy_win" | "greedy_refund" | "admin_adjustment" | string;
  round_id?: string;
  payout?: string;
  refund?: string;
};
