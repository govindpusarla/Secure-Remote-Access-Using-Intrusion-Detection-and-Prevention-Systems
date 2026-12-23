export type Role = 'student' | 'faculty' | 'admin';
export type UserStatus = 'active' | 'suspended';
export type AlertSeverity = 'low' | 'medium' | 'high';
export type AlertStatus = 'new' | 'acknowledged' | 'resolved';

export interface User {
  id: number;
  full_name: string;
  email: string;
  role: Role;
  status: UserStatus;
  created_at: string;
  last_login_at: string | null;
}

export interface UserSession {
  id: number;
  user_id: number;
  ip_address: string;
  user_agent: string;
  login_at: string;
  last_seen_at: string;
  expires_at: string;
  revoked_at: string | null;
  status: 'active' | 'revoked' | 'expired';
  is_current: boolean;
  user?: User;
}

export interface LabResource {
  id: number;
  name: string;
  description: string;
  internal_url: string;
  resource_type: string;
  required_role: Role;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  access_granted?: boolean;
  access_log_id?: number;
  student_id?: number;
  student_name?: string;
  user_role?: Role;
  session_id?: number;
  session_expires_at?: string | null;
  granted_via?: 'role' | 'approved_request';
  accessed_at?: string;
  server_available?: boolean;
  server_status?: 'online' | 'unavailable' | 'unconfigured' | 'invalid';
  server_message?: string;
  launch_url?: string;
}

export interface IdsAlert {
  id: number;
  event_uuid: string | null;
  alert_time: string;
  source_ip: string;
  destination_ip: string;
  source_port: number | null;
  destination_port: number | null;
  protocol: string;
  signature: string;
  signature_id: number | null;
  category: string;
  severity: AlertSeverity;
  display_severity?: 'low' | 'medium' | 'high' | 'critical';
  risk_score: number;
  status: AlertStatus;
  action_taken: string;
  raw_json: Record<string, unknown> | null;
  created_at: string;
}

export interface BlockedIP {
  id: number;
  ip_address: string;
  reason: string;
  source: 'manual' | 'auto_login' | 'auto_ids';
  alert_id: number | null;
  blocked_by_user_id: number | null;
  blocked_by_email: string | null;
  unblocked_by_email: string | null;
  blocked_at: string;
  expires_at: string | null;
  unblocked_at: string | null;
  is_active: boolean;
  raw_is_active: boolean;
}

export interface LoginAttempt {
  id: number;
  user_id: number | null;
  user_email: string | null;
  username_attempted: string;
  ip_address: string;
  user_agent: string;
  result: 'success' | 'failed' | 'blocked';
  failure_reason: string | null;
  created_at: string;
}

export interface AccessLog {
  id: number;
  user_id: number | null;
  user_name?: string | null;
  user_email: string | null;
  user_role?: Role | null;
  resource_id: number | null;
  resource_name: string | null;
  session_id?: number | null;
  ip_address: string;
  action: string;
  result: 'allowed' | 'denied';
  reason: string | null;
  created_at: string;
}

export interface AuditLog {
  id: number;
  actor_user_id: number | null;
  actor_email: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  details: string | null;
  ip_address: string | null;
  created_at: string;
}

export interface Pagination {
  page: number;
  per_page: number;
  total: number;
  pages: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  pagination: Pagination;
}

export interface AccessRequestItem {
  id: number;
  user_id: number;
  user_name: string | null;
  user_email: string | null;
  user_role: Role | null;
  resource_id: number;
  resource_name: string | null;
  resource_required_role: Role | null;
  justification: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewed_by_email: string | null;
  review_note: string | null;
  requested_at: string;
  reviewed_at: string | null;
  expires_at: string | null;
  is_grant_active: boolean;
}

export interface CatalogResource extends LabResource {
  role_allowed: boolean;
  latest_request: AccessRequestItem | null;
}

export interface NotificationItem {
  id: number;
  user_id: number | null;
  audience: 'admin' | 'user';
  category: 'security' | 'access_request' | 'system';
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface LiveNetworkSnapshot {
  timestamp: string;
  source: 'os_live' | 'unavailable';
  ids_mode: 'live' | 'demo';
  rx_kbps: number;
  tx_kbps: number;
  bytes_received: number;
  bytes_sent: number;
  active_connections_count: number;
  total_sockets_sampled: number;
  connections: Array<{
    protocol: string;
    local_address: string;
    remote_address: string;
    state: string;
  }>;
  system_metrics: {
    cpu_percent: number;
    ram_percent: number;
    disk_percent: number;
    network_status: string;
    uptime_seconds: number;
  };
}

export interface DashboardStats {
  generated_at: string;
  window_days: number;
  ids_mode?: 'live' | 'demo';
  pending_access_requests?: number;
  alerts_by_tier?: {
    low: number;
    medium: number;
    high: number;
    critical: number;
  };
  totals: {
    users: number;
    active_users: number;
    users_by_role: Record<string, number>;
    active_resources: number;
    active_sessions: number;
    active_blocked_ips: number;
    alerts: number;
    new_alerts: number;
    allowed_access_window: number;
    denied_access_window: number;
  };
  alerts_by_severity: {
    high: number;
    medium: number;
    low: number;
    [key: string]: number;
  };
  alerts_by_status: {
    new: number;
    acknowledged: number;
    resolved: number;
    [key: string]: number;
  };
  login_summary_24h: {
    total: number;
    success: number;
    failed: number;
    blocked: number;
  };
  daily: Array<{
    date: string;
    alerts: number;
    logins: number;
    failed_logins: number;
    denied_access: number;
  }>;
  hourly_24h?: Array<{
    hour: string;
    threats: number;
    blocked: number;
    allowed: number;
  }>;
  kpi_trends?: {
    threats_24h: number;
    threats_last_hour: number;
    threats_delta_pct: number;
    blocked_24h: number;
    blocked_last_hour: number;
    blocked_delta_pct: number;
    system_health_pct: number;
  };
  top_attack_sources?: Array<{
    source_ip: string;
    region: string;
    lat: number;
    lon: number;
    alerts: number;
    severity: AlertSeverity;
  }>;
  analysis_summary?: {
    status: 'secure' | 'elevated';
    primary_vector: string;
    mitigation_rate: number;
    recommendation: string;
  };
  system_metrics?: {
    cpu_percent: number;
    ram_percent: number;
    disk_percent: number;
    network_status: string;
    uptime_seconds: number;
  };
  recent_alerts: IdsAlert[];
  recent_login_attempts: LoginAttempt[];
  active_sessions: UserSession[];
  system: {
    firewall_mode: string;
    ips_inline_enabled?: boolean;
    inline_queue?: number;
    auto_block_enabled: boolean;
    ids_auto_block_enabled: boolean;
    ids_ingest_configured: boolean;
  };
}

export type SearchGroupType =
  | 'alerts'
  | 'users'
  | 'resources'
  | 'blocked_ips'
  | 'login_attempts'
  | 'access_logs'
  | 'audit_logs'
  | 'access_requests';

export interface SearchResultItem {
  id: number;
  title: string;
  subtitle: string;
  description: string;
  badge: string | null;
  badge_tone: 'cyan' | 'emerald' | 'amber' | 'rose' | 'slate' | 'violet';
  timestamp: string | null;
  url: string;
  meta: Record<string, unknown>;
}

export interface SearchGroup {
  type: SearchGroupType;
  label: string;
  total: number;
  items: SearchResultItem[];
}

export interface SearchResponse {
  query: string;
  groups: SearchGroup[];
  total: number;
  limit: number;
  types: SearchGroupType[];
  took_ms: number;
  message?: string;
}

export interface ReportSummary {
  generated_at: string;
  period_days: number;
  from: string;
  to: string;
  alerts: {
    total: number;
    by_severity: Record<string, number>;
    by_status: Record<string, number>;
    by_category: Record<string, number>;
    top_source_ips: Array<{ source_ip: string; alerts: number }>;
    top_signatures: Array<{ signature: string; alerts: number }>;
    actions: Record<string, number>;
  };
  logins: {
    total: number;
    by_result: Record<string, number>;
    unique_ips: number;
  };
  access: {
    total: number;
    allowed: number;
    denied: number;
  };
  blocked_ips: {
    created: number;
    active_now: number;
    by_source: Record<string, number>;
  };
  audit_events: number;
}
