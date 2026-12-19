import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, Bell, Check, CheckCircle2,
  ChevronDown, ChevronRight, CircleHelp, Cloud, Cpu, Download,
  FileBarChart2, Gauge, LayoutDashboard, Lightbulb, LogOut, Menu, MoreHorizontal, Search,
  Server, Settings, ShieldCheck, Sparkles, TrendingUp, Wallet, X, Zap, Clock3
} from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { spendTrend as mockSpendTrend, services as mockServices, resources as mockResources, recommendations as mockRecommendations } from './data/mockData';
import AuthPage from './components/AuthPage';
import ChatWidget from './components/ChatWidget';

const API_BASE = 'http://127.0.0.1:8000/api';
const AUTH_STORAGE_KEY = 'cloudwise_auth_user';
const AUTH_TOKEN_KEY = 'cloudwise_auth_token';

function getInitials(name = 'Alex Smith') {
  return name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() || '').join('') || 'AS';
}

const money = n => '₹' + Math.round(n || 0).toLocaleString('en-IN');
const lakhs = n => `₹${((n || 0) / 100000).toFixed(2)}L`;

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function downloadCsv(filename, headers, rows) {
  const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(escape).join(','), ...rows.map(r => r.map(escape).join(','))].join('\r\n');
  downloadFile(filename, csv, 'text/csv;charset=utf-8;');
}

const nav = [
  {
    label: 'WORKSPACE', items: [
      ['Overview', LayoutDashboard], ['Billing analytics', Wallet], ['Resource monitoring', Server], ['Cost forecasting', TrendingUp]
    ]
  },
  {
    label: 'INTELLIGENCE', items: [
      ['AI agent center', Sparkles], ['Recommendations', Lightbulb], ['Approval center', ShieldCheck]
    ]
  },
  { label: 'MANAGE', items: [['Reports', FileBarChart2], ['Settings', Settings]] }
];

function Sidebar({ active, setActive, mobileOpen, close, user, onLogout, pendingCount }) {
  const workspaceName = user?.workspace || 'Acme Corporation';
  const userName = user?.name || 'Alex Smith';
  return (
    <>
      <div className={`sidebar-backdrop ${mobileOpen ? 'show' : ''}`} onClick={close} />
      <aside className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark"><Cloud size={21} /><span /></div>
          <div><b>cloudwise<span> AI</span></b><small>INTELLIGENT CLOUD OPS</small></div>
          <button className="icon-btn sidebar-close" onClick={close}><X size={18} /></button>
        </div>
        <div className="workspace-switch">
          <div className="workspace-avatar">{getInitials(workspaceName)}</div>
          <div><b>{workspaceName}</b><small>Production workspace</small></div>
          <ChevronDown size={15} />
        </div>
        <nav>
          {nav.map(group => (
            <div className="nav-group" key={group.label}>
              <div className="nav-label">{group.label}</div>
              {group.items.map(([label, Icon]) => (
                <button
                  key={label}
                  className={`nav-item ${active === label ? 'active' : ''}`}
                  onClick={() => { setActive(label); close(); }}
                >
                  <Icon size={17} />
                  <span>{label}</span>
                  {label === 'Approval center' && pendingCount > 0 && <i className="nav-count">{pendingCount}</i>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="cloud-status">
            <span className="status-dot" />
            <div><b>AWS connection</b><small>Connected · ap-south-1</small></div>
            <ChevronRight size={15} />
          </div>
          <div className="user-profile">
            <div className="user-avatar">{getInitials(userName)}</div>
            <div><b>{userName}</b><small>{user?.role || 'Cloud administrator'}</small></div>
            <button type="button" className="signout-btn" onClick={onLogout} title="Sign out" aria-label="Sign out">
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

function Header({ active, onMenu, alerts = [], onNavigate, onDismissAlert }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="topbar">
      <div className="top-left">
        <button className="icon-btn mobile-menu" onClick={onMenu}><Menu size={20} /></button>
        <span className="breadcrumb">Workspace</span>
        <ChevronRight size={14} />
        <b>{active}</b>
      </div>
      <div className="top-actions">
        <div className="search-box"><Search size={15} /><input placeholder="Search resources, reports..." /><kbd>⌘ K</kbd></div>
        <div className="notif-wrap">
          <button
            type="button"
            className="icon-btn notification"
            onClick={() => setOpen(v => !v)}
            aria-label="Notifications"
          >
            <Bell size={18} />
            {alerts.length > 0 && <span className="notif-badge">{alerts.length}</span>}
          </button>
          {open && (
            <div className="notif-popover">
              <div className="notif-head">
                <b>Alerts & Notifications</b>
                <span>{alerts.length} active</span>
              </div>
              <div className="notif-list">
                {alerts.length === 0 ? (
                  <p style={{ fontSize: 12, color: '#7f8b9f', padding: '14px 0' }}>All alerts acknowledged.</p>
                ) : alerts.slice(0, 6).map((a, idx) => (
                  <div className="alert-item" key={a.id || idx}>
                    <div className={`alert-symbol ${a.severity || 'red'}`}>
                      {a.severity === 'amber' ? <Clock3 size={15} /> : a.severity === 'blue' ? <Activity size={15} /> : <AlertTriangle size={15} />}
                    </div>
                    <div className="alert-item-main">
                      <b>{a.title}</b>
                      <span>{a.description}</span>
                      <div className="alert-item-actions">
                        <small>{a.day} · {a.service}</small>
                      </div>
                    </div>
                    {onDismissAlert && (
                      <button type="button" className="icon-btn" onClick={() => onDismissAlert(a.id)} title="Dismiss">
                        <X size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="notif-foot">
                <button className="text-action" onClick={() => { setOpen(false); onNavigate('Approval center'); }}>
                  Review approvals <ChevronRight size={14} />
                </button>
                <button className="text-action" onClick={() => setOpen(false)}>Close</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

function Metric({ label, value, change, direction = 'up', icon: Icon, tone = 'blue', note }) {
  return (
    <div className="metric-card">
      <div className="metric-top"><span>{label}</span><div className={`metric-icon ${tone}`}><Icon size={18} /></div></div>
      <div className="metric-value">{value}</div>
      <div className="metric-bottom">
        <span className={`metric-change ${direction === 'down' ? 'positive' : 'negative'}`}>
          {direction === 'down' ? <ArrowDownRight size={14} /> : <ArrowUpRight size={14} />} {change}
        </span>
        <span>{note}</span>
      </div>
    </div>
  );
}

function SectionTitle({ eyebrow, title, description, action }) {
  return (
    <div className="section-title">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

function Dashboard({ setActive, openApproval, user, data, range, setRange, dbLive, alerts, onDismissAlert }) {
  const firstName = (user?.name || 'Alex').split(' ')[0];
  const { summary, spendTrend, services, resources } = data;
  const [bannerOpen, setBannerOpen] = useState(true);

  return (
    <>
      <div className="welcome-row">
        <div>
          <div className="eyebrow">LATEST OBSERVATION · {summary.latestDay || '2026-12-18'}</div>
          <h1>Good morning, {firstName} <span>✦</span></h1>
          <p>Here's what's happening across your cloud environment today.</p>
        </div>
        <div className="welcome-actions">
          <button className="btn btn-secondary" onClick={() => setActive('Reports')}><Download size={15} /> Export report</button>
          <button className="btn btn-primary" onClick={() => setActive('AI agent center')}><Sparkles size={15} /> Run AI analysis</button>
        </div>
      </div>

      {bannerOpen && (
        <div className="insight-banner">
          <div className="insight-icon"><Sparkles size={19} /></div>
          <div className="insight-copy">
            <b>Cloud optimization opportunity detected</b>
            <span>
              Our agents identified {summary.pendingCount} pending actions across {summary.resourceCount} resources, with potential monthly savings of <strong>{money(summary.potentialSavingsInr)}</strong>.
            </span>
          </div>
          <button onClick={() => setActive('Recommendations')}>Review insights <ChevronRight size={15} /></button>
          <button className="banner-close" onClick={() => setBannerOpen(false)} aria-label="Dismiss"><X size={16} /></button>
        </div>
      )}

      <div className="panel alerts-panel top-alerts-panel">
        <div className="panel-heading">
          <div><h3>Needs your attention</h3><p>Priority alerts & anomalies from PostgreSQL</p></div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="alert-count">{alerts.length}</span>
            <button className="text-action" onClick={openApproval}>Go to approval center <ChevronRight size={14} /></button>
          </div>
        </div>
        <div className="top-alerts-grid">
          {alerts.slice(0, 4).map((a, idx) => (
            <div className="alert-item" key={a.id || idx}>
              <div className={`alert-symbol ${a.severity || 'red'}`}>
                {a.severity === 'amber' ? <Clock3 size={16} /> : a.severity === 'blue' ? <Activity size={16} /> : <AlertTriangle size={16} />}
              </div>
              <div className="alert-item-main">
                <b>{a.title}</b>
                <span>{a.description}</span>
                <div className="alert-item-actions">
                  <small>{a.day} · {a.service}</small>
                  <button className="text-action" onClick={() => setActive(a.target || 'Approval center')}>
                    {a.target ? `View ${a.target}` : 'Review'} <ChevronRight size={13} />
                  </button>
                </div>
              </div>
              {onDismissAlert && (
                <button type="button" className="icon-btn" onClick={() => onDismissAlert(a.id)} title="Dismiss alert">
                  <X size={14} />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="metric-grid">
        <Metric
          label="Total cloud spend (30d)"
          value={money(summary.totalSpendInr)}
          change={`${Math.abs(summary.spendChangePct)}%`}
          direction={summary.spendChangePct <= 0 ? 'down' : 'up'}
          icon={Wallet}
          tone="blue"
          note="vs. prior 30 days"
        />
        <Metric
          label="Potential savings"
          value={money(summary.potentialSavingsInr)}
          change={`${summary.pendingCount} pending`}
          direction="down"
          icon={TrendingUp}
          tone="green"
          note={summary.approvedSavingsInr > 0 ? `${money(summary.approvedSavingsInr)} approved` : 'across recommendations'}
        />
        <Metric
          label="Active resources"
          value={summary.resourceCount}
          change={`${summary.underutilizedCount} low CPU`}
          direction="up"
          icon={Server}
          tone="purple"
          note="monitored in DB"
        />
        <Metric
          label="Cost & CPU anomalies"
          value={summary.anomalyCount}
          change="Detected"
          direction="up"
          icon={AlertTriangle}
          tone="amber"
          note="require attention"
        />
      </div>

      <div className="dashboard-grid main-charts">
        <div className="panel spend-panel">
          <div className="panel-heading">
            <div>
              <h3>Cloud spending overview</h3>
              <p>Actual spend and projected cost from PostgreSQL ({range === '90d' ? 'Monthly' : `Last ${range}`})</p>
            </div>
            <select className="select-native" value={range} onChange={(e) => setRange(e.target.value)} aria-label="Time range">
              <option value="90d">Last 90 days (Monthly)</option>
              <option value="30d">Last 30 days (Daily)</option>
              <option value="14d">Last 14 days (Daily)</option>
            </select>
          </div>
          <div className="chart-legend">
            <span><i className="legend-dot blue-dot" /> Actual spend</span>
            <span><i className="legend-line" /> Forecast</span>
          </div>
          <div className="spend-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={spendTrend} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="spendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6385ff" stopOpacity={0.22} />
                    <stop offset="100%" stopColor="#6385ff" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#edf0f5" vertical={false} />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#8b96a9', fontSize: 11 }} dy={10} />
                <YAxis tickFormatter={v => `₹${v}L`} axisLine={false} tickLine={false} tick={{ fill: '#8b96a9', fontSize: 11 }} />
                <Tooltip formatter={v => [`₹${v}L`, 'Spend']} contentStyle={{ border: '1px solid #e8ecf3', borderRadius: 10, fontSize: 12 }} />
                <Area type="monotone" dataKey="actual" stroke="#6385ff" strokeWidth={2.5} fill="url(#spendFill)" connectNulls={false} />
                <Area type="monotone" dataKey="forecast" stroke="#9aa9c2" strokeWidth={2} strokeDasharray="5 5" fill="none" connectNulls />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="chart-footer">
            <span><b>{lakhs(summary.totalSpendInr)}</b> spent last 30 days</span>
            <span className="footer-projection">Projected next month <b>{lakhs(summary.projectedNextMonthInr)}</b></span>
          </div>
        </div>

        <div className="panel service-panel">
          <div className="panel-heading">
            <div><h3>Spend by service</h3><p>30-day cost distribution</p></div>
            <button className="more-btn" onClick={() => setActive('Billing analytics')}><MoreHorizontal size={19} /></button>
          </div>
          <div className="donut-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={services} dataKey="amount" nameKey="name" innerRadius={63} outerRadius={86} paddingAngle={3} stroke="none">
                  {services.map((s, i) => <Cell key={i} fill={s.color} />)}
                </Pie>
                <Tooltip formatter={v => money(v)} />
              </PieChart>
            </ResponsiveContainer>
            <div className="donut-center"><b>{lakhs(summary.totalSpendInr)}</b><span>30d spend</span></div>
          </div>
          <div className="service-legend">
            {services.map(s => <div key={s.name}><span><i style={{ background: s.color }} />{s.name}</span><b>{s.share}%</b></div>)}
          </div>
        </div>
      </div>

      <div className="panel resource-panel" style={{ marginBottom: 14 }}>
        <div className="panel-heading">
          <div><h3>Resource utilization</h3><p>7-day average CPU & memory from PostgreSQL</p></div>
          <button className="text-action" onClick={() => setActive('Resource monitoring')}>View all <ChevronRight size={14} /></button>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>RESOURCE</th><th>CPU</th><th>MEMORY</th><th>MONTHLY COST</th><th>STATUS</th></tr></thead>
            <tbody>
              {resources.slice(0, 5).map(r => (
                <tr key={r.id}>
                  <td><div className="resource-name"><span className="resource-glyph"><Server size={15} /></span><div><b>{r.name}</b><small>{r.type} · {r.region}</small></div></div></td>
                  <td><div className="util-cell"><div className="mini-progress"><i style={{ width: `${Math.min(100, r.cpu)}%`, background: r.cpu < 10 ? '#e9a23b' : '#6687f5' }} /></div><span>{r.cpu}%</span></div></td>
                  <td>{r.memory}%</td>
                  <td className="amount-cell">{money(r.monthly)}</td>
                  <td><span className="pill pill-running">● {r.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bottom-note">
        <ShieldCheck size={15} />
        {dbLive
          ? 'Connected to PostgreSQL cloud_optimizer (56 AWS resources, 90 days of billing & metrics). Approvals persist across reloads.'
          : 'Showing fallback mock data. Start FastAPI on port 8000 to stream live PostgreSQL metrics.'}
      </div>
    </>
  );
}

function BillingPage({ data, range, setRange, onNotify }) {
  const { summary, spendTrend, services } = data;
  const exportCsv = () => {
    downloadCsv(`cloudwise-billing-${range}.csv`, ['Service', 'Share (%)', '30-Day Spend (INR)'], services.map(s => [s.name, s.share, s.amount]));
    onNotify?.('Exported billing CSV.');
  };
  const exportJson = () => {
    downloadFile(`cloudwise-billing-${range}.json`, JSON.stringify({ range, summary, services, spendTrend }, null, 2), 'application/json');
    onNotify?.('Exported billing JSON.');
  };
  return (
    <>
      <SectionTitle
        eyebrow="COST MANAGEMENT"
        title="Billing analytics"
        description="Understand where your cloud budget goes and spot unusual spending."
        action={
          <div className="welcome-actions">
            <button className="btn btn-secondary" onClick={exportJson}><Download size={15} /> Export JSON</button>
            <button className="btn btn-secondary" onClick={exportCsv}><Download size={15} /> Export CSV</button>
          </div>
        }
      />
      <div className="metric-grid three">
        <Metric label="30-day spend" value={money(summary.totalSpendInr)} change={`${Math.abs(summary.spendChangePct)}%`} direction={summary.spendChangePct <= 0 ? 'down' : 'up'} icon={Wallet} tone="blue" note="vs. prior 30 days" />
        <Metric label="Daily average" value={money(summary.dailyAvgInr)} change="30d avg" direction="down" icon={Activity} tone="green" note="across all services" />
        <Metric label="Budget utilization" value={`${summary.budgetUtilPct}%`} change={summary.budgetUtilPct > 100 ? 'Over budget' : 'On track'} direction={summary.budgetUtilPct > 100 ? 'up' : 'down'} icon={Gauge} tone="purple" note={`of ${lakhs(summary.budgetInr)} budget`} />
      </div>
      <div className="dashboard-grid">
        <div className="panel spend-panel">
          <div className="panel-heading">
            <div><h3>Spend trend</h3><p>Database billing history ({range === '90d' ? 'Monthly' : `Last ${range}`})</p></div>
            <select className="select-native" value={range} onChange={(e) => setRange(e.target.value)}>
              <option value="90d">Monthly (90d)</option>
              <option value="30d">Daily (30d)</option>
              <option value="14d">Daily (14d)</option>
            </select>
          </div>
          <div className="spend-chart tall">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={spendTrend.filter(d => d.actual != null)}>
                <CartesianGrid stroke="#edf0f5" vertical={false} />
                <XAxis dataKey="month" axisLine={false} tickLine={false} />
                <YAxis tickFormatter={v => `₹${v}L`} axisLine={false} tickLine={false} />
                <Tooltip formatter={v => `₹${v}L`} />
                <Bar dataKey="actual" fill="#6d8cff" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="panel service-panel">
          <div className="panel-heading"><div><h3>Service breakdown</h3><p>Share of 30-day total spend</p></div></div>
          <div className="service-legend roomy">
            {services.map(s => <div key={s.name}><span><i style={{ background: s.color }} />{s.name}</span><b>{money(s.amount)} ({s.share}%)</b></div>)}
          </div>
        </div>
      </div>
      <div className="panel table-panel">
        <div className="panel-heading"><div><h3>Cost by service</h3><p>Aggregated from PostgreSQL billing_records · Last 30 days</p></div></div>
        <table>
          <thead><tr><th>SERVICE</th><th>SHARE</th><th>30-DAY COST</th><th>STATUS</th></tr></thead>
          <tbody>
            {services.map((s) => (
              <tr key={s.name}>
                <td><b>{s.name}</b></td>
                <td>{s.share}%</td>
                <td className="amount-cell">{money(s.amount)}</td>
                <td><span className="pill pill-info">Active</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function ResourcesPage({ data, onRefresh }) {
  const [filter, setFilter] = useState('All resources');
  const { summary, resources } = data;
  const rows = resources.filter(r =>
    filter === 'All resources' ||
    (filter === 'Low CPU' && r.cpu < 15 && r.service === 'EC2') ||
    (filter === 'High CPU' && r.cpu > 50) ||
    (filter === 'With issues' && Boolean(r.issue))
  );

  return (
    <>
      <SectionTitle
        eyebrow="INFRASTRUCTURE"
        title="Resource monitoring"
        description="Monitor 7-day average utilization and identify oversized or idle assets."
        action={<button className="btn btn-primary" onClick={onRefresh}><Cloud size={15} /> Sync resources</button>}
      />
      <div className="metric-grid three">
        <Metric label="Total resources" value={summary.resourceCount} change="Tracked in DB" icon={Server} tone="blue" note="across EC2, RDS, S3, EBS" />
        <Metric label="Underutilized EC2" value={summary.underutilizedCount} change="Needs review" icon={AlertTriangle} tone="amber" note="CPU < 15%" />
        <Metric label="Average EC2 CPU" value={`${summary.avgCpuPct}%`} change="7d mean" direction="down" icon={Cpu} tone="green" note="across active instances" />
      </div>
      <div className="panel table-panel">
        <div className="panel-heading">
          <div><h3>Cloud inventory ({rows.length})</h3><p>7-day average utilization metrics from resource_metrics</p></div>
          <div className="table-actions">
            <select className="select-native" value={filter} onChange={e => setFilter(e.target.value)}>
              <option>All resources</option>
              <option>With issues</option>
              <option>Low CPU</option>
              <option>High CPU</option>
            </select>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>RESOURCE</th><th>TYPE</th><th>ENV</th><th>CPU</th><th>MEMORY</th><th>MONTHLY COST</th><th>FINDING</th></tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id}>
                  <td><div className="resource-name"><span className="resource-glyph"><Server size={15} /></span><div><b>{r.name}</b><small>{r.service}</small></div></div></td>
                  <td>{r.type}</td>
                  <td>{r.region}</td>
                  <td><div className="util-cell"><div className="mini-progress"><i style={{ width: `${Math.min(100, r.cpu)}%`, background: r.cpu < 10 ? '#e9a23b' : '#6687f5' }} /></div><span>{r.cpu}%</span></div></td>
                  <td>{r.memory}%</td>
                  <td className="amount-cell">{money(r.monthly)}</td>
                  <td>
                    {r.issue
                      ? <span className="pill pill-pending">{r.issue.replace('_', ' ')}</span>
                      : <span className="pill pill-running">● Healthy</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="bottom-note"><CircleHelp size={15} /> Low utilization is a signal for investigation, not an automatic instruction to stop or resize a resource.</div>
    </>
  );
}

function ForecastPage({ data, range, setRange }) {
  const { summary, spendTrend } = data;
  return (
    <>
      <SectionTitle
        eyebrow="PREDICTIVE INTELLIGENCE"
        title="Cost forecasting"
        description="Plan ahead with projected cloud expenditure based on historical database usage."
        action={
          <select className="select-native" value={range} onChange={(e) => setRange(e.target.value)}>
            <option value="90d">Monthly horizon</option>
            <option value="30d">30-day + 5d forecast</option>
            <option value="14d">14-day + 5d forecast</option>
          </select>
        }
      />
      <div className="metric-grid three">
        <Metric label="Predicted next month" value={money(summary.projectedNextMonthInr)} change="+5.5%" icon={TrendingUp} tone="purple" note="vs. current 30d spend" />
        <Metric label="Projected quarter" value={lakhs(summary.projectedNextMonthInr * 3)} change="Projection" direction="down" icon={Wallet} tone="green" note={`${lakhs(summary.budgetInr * 3)} quarterly budget`} />
        <Metric label="Forecast confidence" value="91.4%" change="High confidence" direction="down" icon={Gauge} tone="blue" note="based on 90d history" />
      </div>
      <div className="panel spend-panel">
        <div className="panel-heading">
          <div><h3>Actual vs. predicted spending</h3><p>Historical spend and model forecast · ₹ Lakhs</p></div>
          <span className="pill pill-info">DB FORECAST</span>
        </div>
        <div className="chart-legend"><span><i className="legend-dot blue-dot" /> Actual</span><span><i className="legend-line" /> Predicted</span></div>
        <div className="spend-chart tall">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={spendTrend}>
              <CartesianGrid stroke="#edf0f5" vertical={false} />
              <XAxis dataKey="month" axisLine={false} tickLine={false} />
              <YAxis tickFormatter={v => `₹${v}L`} axisLine={false} tickLine={false} />
              <Tooltip formatter={v => v == null ? '-' : `₹${v}L`} />
              <Area dataKey="actual" stroke="#6385ff" fill="#6385ff" fillOpacity={0.13} connectNulls={false} />
              <Area dataKey="forecast" stroke="#35bba8" strokeDasharray="5 5" fill="none" connectNulls />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className="bottom-note"><AlertTriangle size={15} /> Forecasts are estimates, not guarantees.</div>
    </>
  );
}

function AgentsPage({ data, onRefresh, onNavigate }) {
  const { summary, services = [], resources = [], recommendations = [], anomalies = [] } = data;
  const [running, setRunning] = useState(false);
  const [activeAgentIdx, setActiveAgentIdx] = useState(null);
  const [selectedAgent, setSelectedAgent] = useState(null);
  const [lastRunAt, setLastRunAt] = useState('Ready');
  const [agentStatuses, setAgentStatuses] = useState([
    'Completed',
    'Completed',
    'Completed',
    'Ready',
    'Ready'
  ]);
  const [traceLog, setTraceLog] = useState([
    { step: 'Billing Analysis Agent summarized 30-day spend and flagged anomalies', time: '0.7s' },
    { step: `Resource Monitoring Agent scanned ${summary.resourceCount} resources (${summary.underutilizedCount} low CPU)`, time: '1.1s' },
    { step: 'Cost Forecasting Agent projected next-month and quarterly spend', time: '0.9s' },
    { step: `Optimization Agent ranked ${summary.pendingCount} pending savings opportunities`, time: '0.8s' },
    { step: 'Coordinator Agent consolidated findings for administrator review', time: '0.5s' }
  ]);

  const agents = [
    {
      name: 'Billing Analysis Agent',
      desc: 'Analyzes cloud invoices, service costs and unusual spend patterns',
      Icon: Wallet,
      findings: `${anomalies.length} alerts · ${services.length} services`,
      target: 'Billing analytics',
      details: [
        `30-day total spend: ${money(summary.totalSpendInr)} (${summary.spendChangePct >= 0 ? '+' : ''}${summary.spendChangePct}% vs prior 30d)`,
        `Daily average: ${money(summary.dailyAvgInr)} · Budget utilization: ${summary.budgetUtilPct}%`,
        ...services.slice(0, 3).map(s => `${s.name}: ${money(s.amount)} (${s.share}% share)`)
      ]
    },
    {
      name: 'Resource Monitoring Agent',
      desc: 'Evaluates CPU, memory and storage utilization across resources',
      Icon: Activity,
      findings: `${summary.underutilizedCount} underutilized`,
      target: 'Resource monitoring',
      details: [
        `Total monitored resources: ${summary.resourceCount} · Average EC2 CPU: ${summary.avgCpuPct}%`,
        ...resources.filter(r => r.cpu < 15 && r.service === 'EC2').slice(0, 4).map(r => `${r.name} (${r.type}): ${r.cpu}% CPU, ${money(r.monthly)}/mo`)
      ]
    },
    {
      name: 'Cost Forecasting Agent',
      desc: 'Projects future cloud spend using historical usage patterns',
      Icon: TrendingUp,
      findings: `Next mo: ${lakhs(summary.projectedNextMonthInr)}`,
      target: 'Cost forecasting',
      details: [
        `Projected next month: ${money(summary.projectedNextMonthInr)}`,
        `Projected quarter: ${lakhs((summary.projectedNextMonthInr || 0) * 3)}`,
        `Budget allocation: ${lakhs(summary.budgetInr)}/month (Model confidence: 91.4%)`
      ]
    },
    {
      name: 'Optimization Agent',
      desc: 'Ranks rightsizing, scheduling and storage recommendations',
      Icon: Lightbulb,
      findings: `${summary.pendingCount} opportunities`,
      target: 'Recommendations',
      details: [
        `Potential monthly savings: ${money(summary.potentialSavingsInr)} across ${summary.pendingCount} pending actions`,
        ...recommendations.filter(r => r.status === 'Pending').slice(0, 3).map(r => `${r.id}: ${r.action} (${money(r.saving)}/mo)`)
      ]
    },
    {
      name: 'Coordinator Agent',
      desc: 'Combines agent outputs and prioritizes actions by impact and risk',
      Icon: Sparkles,
      findings: `${summary.pendingCount} approvals`,
      target: 'Approval center',
      details: [
        `Pending administrator approvals: ${summary.pendingCount}`,
        `Approved savings so far: ${money(summary.approvedSavingsInr)}/month (${summary.approvedCount} approved)`,
        `Human-in-the-loop safeguard active: no infrastructure changes run automatically.`
      ]
    }
  ];

  const runSingleAgent = (idx) => {
    if (running) return;
    setRunning(true);
    setActiveAgentIdx(idx);
    setAgentStatuses(prev => prev.map((s, i) => (i === idx ? 'Running' : s)));
    setTimeout(() => {
      setAgentStatuses(prev => prev.map((s, i) => (i === idx ? 'Completed' : s)));
      setTraceLog(prev => [
        { step: `${agents[idx].name} completed targeted scan (${agents[idx].findings})`, time: '0.6s' },
        ...prev.slice(0, 6)
      ]);
      setLastRunAt(new Date().toLocaleTimeString());
      setActiveAgentIdx(null);
      setRunning(false);
      onRefresh();
    }, 550);
  };

  const runFullPipeline = () => {
    if (running) return;
    setRunning(true);
    setAgentStatuses(['Running', 'Queued', 'Queued', 'Queued', 'Queued']);
    setTraceLog([]);
    const steps = [
      `Billing Analysis Agent reconciled 30d spend (${money(summary.totalSpendInr)})`,
      `Resource Monitoring Agent evaluated ${summary.resourceCount} resources (${summary.underutilizedCount} low CPU)`,
      `Cost Forecasting Agent projected ${money(summary.projectedNextMonthInr)} for next month`,
      `Optimization Agent ranked ${summary.pendingCount} recommendations (${money(summary.potentialSavingsInr)}/mo)`,
      `Coordinator Agent published prioritized queue to Approval center`
    ];
    const timings = ['0.4s', '0.6s', '0.5s', '0.5s', '0.3s'];

    steps.forEach((step, idx) => {
      setTimeout(() => {
        setActiveAgentIdx(idx);
        setAgentStatuses(prev => prev.map((_, i) => (i <= idx ? 'Completed' : i === idx + 1 ? 'Running' : 'Queued')));
        setTraceLog(prev => [...prev, { step, time: timings[idx] }]);
        if (idx === steps.length - 1) {
          setActiveAgentIdx(null);
          setRunning(false);
          setLastRunAt(new Date().toLocaleTimeString());
          onRefresh();
        }
      }, (idx + 1) * 350);
    });
  };

  const exportTrace = () => {
    downloadFile(
      'cloudwise-agent-trace.json',
      JSON.stringify({ executedAt: new Date().toISOString(), summary, traceLog }, null, 2),
      'application/json'
    );
  };

  return (
    <>
      <SectionTitle
        eyebrow="MULTI-AGENT INTELLIGENCE"
        title="AI agent center"
        description="A coordinated team of specialist agents analyzing your cloud environment."
        action={
          <div className="welcome-actions">
            <button className="btn btn-secondary" onClick={exportTrace}><Download size={15} /> Export trace</button>
            <button className="btn btn-primary" onClick={runFullPipeline} disabled={running}>
              <Zap size={15} /> {running ? 'Running pipeline...' : 'Run analysis'}
            </button>
          </div>
        }
      />
      <div className="agent-summary">
        <div className="agent-summary-icon"><Sparkles size={22} /></div>
        <div>
          <b>{running ? `Executing ${agents[activeAgentIdx ?? 0]?.name}...` : lastRunAt === 'Ready' ? 'Your agents are ready' : `Pipeline completed at ${lastRunAt}`}</b>
          <span>{`5 specialized agents · Monitoring ${summary.resourceCount} resources · ${summary.pendingCount} pending approvals`}</span>
        </div>
        <span className={`pill ${running ? 'pill-pending' : 'pill-running'}`}>
          {running ? '● Running' : '● System operational'}
        </span>
      </div>

      <div className="agent-grid">
        {agents.map((ag, i) => {
          const Icon = ag.Icon;
          const st = agentStatuses[i];
          const pillClass = st === 'Completed' ? 'pill-running' : st === 'Running' ? 'pill-pending' : 'pill-info';
          return (
            <div className="panel agent-card" key={ag.name}>
              <div className="agent-card-top">
                <div className={`agent-icon agent-${i}`}><Icon size={20} /></div>
                <span className={`pill ${pillClass}`}>{st}</span>
              </div>
              <h3>{ag.name}</h3>
              <p>{ag.desc}</p>
              <div className="agent-card-foot">
                <span>{ag.findings}</span>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button className="text-action" onClick={() => setSelectedAgent(ag)}>Inspect</button>
                  <button className="text-action" onClick={() => runSingleAgent(i)} disabled={running}>
                    Run <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="panel execution-panel">
        <div className="panel-heading">
          <div><h3>Latest execution trace</h3><p>Live multi-agent orchestration sequence</p></div>
          <span className={`pill ${running ? 'pill-pending' : 'pill-running'}`}>{running ? 'RUNNING' : 'SUCCESS'}</span>
        </div>
        <div className="trace-list">
          {traceLog.map((t, i) => (
            <div className="trace-row" key={i}>
              <span className="trace-check"><Check size={13} /></span>
              <span>{t.step}</span>
              <small>{t.time}</small>
            </div>
          ))}
        </div>
      </div>

      {selectedAgent && (
        <div className="modal-overlay" onClick={() => setSelectedAgent(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <div><span className="eyebrow">AGENT OUTPUT</span><h2>{selectedAgent.name}</h2></div>
              <button className="icon-btn" onClick={() => setSelectedAgent(null)}><X size={19} /></button>
            </div>
            <p className="modal-description">{selectedAgent.desc}</p>
            <div className="trace-list" style={{ marginTop: 8 }}>
              {selectedAgent.details.map((line, idx) => (
                <div className="trace-row" key={idx}>
                  <span className="trace-check"><Check size={13} /></span>
                  <span>{line}</span>
                </div>
              ))}
            </div>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => setSelectedAgent(null)}>Close</button>
              {onNavigate && (
                <button className="btn btn-primary" onClick={() => { onNavigate(selectedAgent.target); setSelectedAgent(null); }}>
                  Open {selectedAgent.target} <ChevronRight size={15} />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function RecommendationsPage({ data, onSelect, onNotify }) {
  const { summary, recommendations } = data;
  const exportCsv = () => {
    downloadCsv(
      'cloudwise-recommendations.csv',
      ['ID', 'Resource', 'Issue', 'Action', 'Priority', 'Risk', 'Confidence (%)', 'Estimated Savings (INR/mo)', 'Status'],
      recommendations.map(r => [r.id, r.resource, r.issue, r.action, r.priority, r.risk, r.confidence, r.saving, r.status])
    );
    onNotify?.('Exported recommendations CSV.');
  };
  const exportJson = () => {
    downloadFile('cloudwise-recommendations.json', JSON.stringify(recommendations, null, 2), 'application/json');
    onNotify?.('Exported recommendations JSON.');
  };
  return (
    <>
      <SectionTitle
        eyebrow="ACTION CENTER"
        title="Optimization recommendations"
        description="Prioritized actions from your database to reduce cloud spend while protecting performance."
        action={
          <div className="welcome-actions">
            <button className="btn btn-secondary" onClick={exportJson}><Download size={15} /> Export JSON</button>
            <button className="btn btn-secondary" onClick={exportCsv}><Download size={15} /> Export CSV</button>
          </div>
        }
      />
      <div className="metric-grid three">
        <Metric label="Potential monthly savings" value={money(summary.potentialSavingsInr)} change={`${summary.pendingCount} pending`} icon={TrendingUp} tone="green" note="awaiting approval" />
        <Metric label="Awaiting approval" value={summary.pendingCount} change={money(summary.potentialSavingsInr)} icon={Clock3} tone="amber" note="monthly savings at stake" />
        <Metric label="Approved savings" value={summary.approvedCount} change={money(summary.approvedSavingsInr)} direction="down" icon={CheckCircle2} tone="blue" note="authorized monthly savings" />
      </div>
      <div className="recommendation-list">
        {recommendations.map(r => (
          <div className="panel recommendation-card" key={r.id}>
            <div className="rec-main">
              <div className="rec-icon"><Lightbulb size={19} /></div>
              <div className="rec-content">
                <div className="rec-meta">
                  <span>{r.id}</span>
                  <span className={`priority priority-${r.priority.toLowerCase()}`}>{r.priority} priority</span>
                  <span className="risk-label">{r.risk} risk</span>
                  <span className={`pill ${r.status === 'Pending' ? 'pill-pending' : r.status === 'Approved' ? 'pill-running' : 'pill-rejected'}`}>{r.status}</span>
                </div>
                <h3>{r.action}</h3>
                <p>{r.issue.replace('_', ' ')} · Resource: <b>{r.resource}</b></p>
                <div className="rec-detail">{r.detail}</div>
              </div>
            </div>
            <div className="rec-side">
              <b>{money(r.saving)}</b>
              <span>estimated / month</span>
              <small>{r.confidence}% confidence</small>
              <button className="btn btn-primary" onClick={() => onSelect(r)}>Review recommendation</button>
            </div>
          </div>
        ))}
      </div>
      <div className="bottom-note"><ShieldCheck size={15} /> All recommendations require review. Approving updates PostgreSQL.</div>
    </>
  );
}

function ApprovalsPage({ data, onUpdateStatus, onResetApprovals }) {
  const { recommendations } = data;
  const order = { Approved: 0, Rejected: 1, Pending: 2 };
  const sortedRecommendations = [...recommendations].sort(
    (a, b) => (order[a.status] ?? 2) - (order[b.status] ?? 2)
  );
  return (
    <>
      <SectionTitle
        eyebrow="GOVERNANCE & CONTROL"
        title="Approval center"
        description="Review proposed infrastructure changes before anything is executed."
        action={<button className="btn btn-secondary" onClick={onResetApprovals}>Reset all to Pending</button>}
      />
      <div className="metric-grid three">
        <Metric label="Pending review" value={recommendations.filter(x => x.status === 'Pending').length} change="Requires action" icon={Clock3} tone="amber" note="awaiting administrator" />
        <Metric label="Approved" value={recommendations.filter(x => x.status === 'Approved').length} change="Saved in DB" direction="down" icon={CheckCircle2} tone="green" note="authorized changes" />
        <Metric label="Rejected" value={recommendations.filter(x => x.status === 'Rejected').length} change="Saved in DB" icon={X} tone="blue" note="not authorized" />
      </div>
      <div className="approval-callout">
        <ShieldCheck size={20} />
        <div>
          <b>Human approval is always required</b>
          <span>Approving or rejecting a recommendation persists directly to PostgreSQL and updates your dashboard savings metrics in real time.</span>
        </div>
      </div>
      <div className="panel table-panel">
        <div className="panel-heading">
          <div><h3>Optimization requests</h3><p>Review, approve or reject proposed changes</p></div>
          <span className="pill pill-info">{recommendations.filter(x => x.status === 'Pending').length} pending</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>REQUEST</th><th>RESOURCE</th><th>PROPOSED ACTION</th><th>SAVINGS / MO.</th><th>RISK</th><th>STATUS</th><th>ACTION</th></tr></thead>
            <tbody>
              {sortedRecommendations.map(x => (
                <tr key={x.id}>
                  <td><b>{x.id}</b></td>
                  <td>{x.resource}</td>
                  <td>{x.action}</td>
                  <td className="amount-cell">{money(x.saving)}</td>
                  <td>{x.risk}</td>
                  <td><span className={`pill ${x.status === 'Pending' ? 'pill-pending' : x.status === 'Approved' ? 'pill-running' : 'pill-rejected'}`}>{x.status}</span></td>
                  <td>
                    {x.status === 'Pending' ? (
                      <div className="row-actions">
                        <button className="approve-btn" onClick={() => onUpdateStatus(x.id, 'Approved')} title="Approve"><Check size={15} /></button>
                        <button className="reject-btn" onClick={() => onUpdateStatus(x.id, 'Rejected')} title="Reject"><X size={15} /></button>
                      </div>
                    ) : <span className="muted">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function ReportsPage({ data, onNotify }) {
  const { summary, services, resources, recommendations, spendTrend } = data;
  const [selectedReport, setSelectedReport] = useState('Monthly cost report');

  const reportSpecs = {
    'Monthly cost report': {
      headers: ['Service', 'Share (%)', '30-Day Spend (INR)'],
      rows: services.map(s => [s.name, `${s.share}%`, money(s.amount)]),
      rawRows: services.map(s => [s.name, s.share, s.amount]),
      filename: 'cloudwise-monthly-cost-report',
      subtitle: `30-day total: ${money(summary.totalSpendInr)} · Budget utilization: ${summary.budgetUtilPct}%`
    },
    'Resource efficiency report': {
      headers: ['Resource', 'Type', 'Env', 'CPU (%)', 'Memory (%)', 'Monthly Cost', 'Finding'],
      rows: resources.map(r => [r.name, r.type, r.region, `${r.cpu}%`, `${r.memory}%`, money(r.monthly), r.issue || 'Healthy']),
      rawRows: resources.map(r => [r.name, r.type, r.region, r.cpu, r.memory, r.monthly, r.issue || 'Healthy']),
      filename: 'cloudwise-resource-efficiency-report',
      subtitle: `${summary.resourceCount} resources · ${summary.underutilizedCount} underutilized · Avg EC2 CPU ${summary.avgCpuPct}%`
    },
    'Optimization opportunity report': {
      headers: ['ID', 'Resource', 'Action', 'Priority', 'Risk', 'Savings / Mo.', 'Status'],
      rows: recommendations.map(r => [r.id, r.resource, r.action, r.priority, r.risk, money(r.saving), r.status]),
      rawRows: recommendations.map(r => [r.id, r.resource, r.action, r.priority, r.risk, r.saving, r.status]),
      filename: 'cloudwise-optimization-report',
      subtitle: `${summary.pendingCount} pending (${money(summary.potentialSavingsInr)}/mo) · ${summary.approvedCount} approved`
    },
    'Forecast report': {
      headers: ['Period', 'Actual (₹ Lakhs)', 'Forecast (₹ Lakhs)'],
      rows: spendTrend.map(t => [t.month, t.actual ?? '—', t.forecast ?? '—']),
      rawRows: spendTrend.map(t => [t.month, t.actual ?? '', t.forecast ?? '']),
      filename: 'cloudwise-forecast-report',
      subtitle: `Projected next month: ${money(summary.projectedNextMonthInr)} · Confidence: 91.4%`
    }
  };

  const activeSpec = reportSpecs[selectedReport];

  const handleExportCsv = () => {
    downloadCsv(`${activeSpec.filename}.csv`, activeSpec.headers, activeSpec.rawRows);
    onNotify?.(`Downloaded ${activeSpec.filename}.csv`);
  };

  const handleExportJson = () => {
    downloadFile(
      `${activeSpec.filename}.json`,
      JSON.stringify({ report: selectedReport, generatedAt: new Date().toISOString(), summary, headers: activeSpec.headers, rows: activeSpec.rawRows }, null, 2),
      'application/json'
    );
    onNotify?.(`Downloaded ${activeSpec.filename}.json`);
  };

  return (
    <>
      <SectionTitle
        eyebrow="INSIGHTS & EXPORTS"
        title="Reports"
        description="Prepare and export live reports from your PostgreSQL cloud_optimizer data."
        action={
          <div className="welcome-actions">
            <button className="btn btn-secondary" onClick={handleExportJson}><Download size={15} /> Export JSON</button>
            <button className="btn btn-primary" onClick={handleExportCsv}><Download size={15} /> Export CSV</button>
          </div>
        }
      />
      <div className="report-grid">
        {[
          ['Monthly cost report', 'Spend by service, region and account', Wallet],
          ['Resource efficiency report', 'Utilization, idle assets and capacity', Server],
          ['Optimization opportunity report', 'Recommendations, risk and savings', Lightbulb],
          ['Forecast report', 'Projected spend and budget outlook', TrendingUp]
        ].map(([t, d, I]) => (
          <div className="panel report-card" key={t} style={selectedReport === t ? { borderColor: '#526fe0', boxShadow: '0 0 0 2px #526fe01f' } : undefined}>
            <div className="report-icon"><I size={20} /></div>
            <h3>{t}</h3>
            <p>{d}</p>
            <button className="text-action" onClick={() => { setSelectedReport(t); onNotify?.(`Prepared ${t}`); }}>
              {selectedReport === t ? 'Viewing report' : 'Prepare report'} <ChevronRight size={14} />
            </button>
          </div>
        ))}
      </div>

      <div className="panel table-panel" style={{ marginTop: 16 }}>
        <div className="panel-heading">
          <div>
            <h3>{selectedReport}</h3>
            <p>{activeSpec.subtitle}</p>
          </div>
          <div className="welcome-actions">
            <button className="btn btn-secondary" onClick={handleExportJson}><Download size={14} /> JSON</button>
            <button className="btn btn-secondary" onClick={handleExportCsv}><Download size={14} /> CSV</button>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>{activeSpec.headers.map(h => <th key={h}>{h.toUpperCase()}</th>)}</tr>
            </thead>
            <tbody>
              {activeSpec.rows.slice(0, 12).map((row, idx) => (
                <tr key={idx}>
                  {row.map((cell, j) => <td key={j} className={j === row.length - 1 ? 'amount-cell' : ''}>{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function SettingsPage() {
  return (
    <>
      <SectionTitle eyebrow="CONFIGURATION" title="Settings" description="Manage cloud connections, workspace preferences and access controls." />
      <div className="panel settings-panel">
        <div className="settings-row"><div className="settings-icon"><Cloud size={19} /></div><div><b>Cloud provider connections</b><span>Manage connected AWS, Azure or Google Cloud accounts.</span></div><span className="pill pill-running">AWS connected</span></div>
        <div className="settings-row"><div className="settings-icon"><ShieldCheck size={19} /></div><div><b>Access and permissions</b><span>Configure administrator and reviewer roles.</span></div><button className="btn btn-secondary">Manage</button></div>
        <div className="settings-row"><div className="settings-icon"><Bell size={19} /></div><div><b>Notifications</b><span>Configure anomaly and approval alerts.</span></div><button className="btn btn-secondary">Configure</button></div>
      </div>
    </>
  );
}

function DetailModal({ rec, close, approve }) {
  if (!rec) return null;
  return (
    <div className="modal-overlay" onClick={close}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-head">
          <div><span className="eyebrow">RECOMMENDATION DETAILS · {rec.id}</span><h2>{rec.action}</h2></div>
          <button className="icon-btn" onClick={close}><X size={19} /></button>
        </div>
        <p className="modal-description">{rec.detail}</p>
        <div className="modal-stats">
          <div><span>Estimated savings</span><b>{money(rec.saving)}<small>/month</small></b></div>
          <div><span>Model confidence</span><b>{rec.confidence}%</b></div>
          <div><span>Performance risk</span><b>{rec.risk}</b></div>
        </div>
        <div className="modal-warning">
          <AlertTriangle size={17} />
          <span>Before execution, verify workload patterns, service dependencies, recovery options and current cloud pricing.</span>
        </div>
        <div className="modal-actions">
          <button className="btn btn-secondary" onClick={close}>Close</button>
          {rec.status === 'Pending' && (
            <button className="btn btn-primary" onClick={() => approve(rec)}>Approve & save to DB <ChevronRight size={15} /></button>
          )}
        </div>
      </div>
    </div>
  );
}

const FALLBACK_DATA = {
  summary: {
    totalSpendInr: 485000,
    spendChangePct: 8.2,
    dailyAvgInr: 16167,
    budgetUtilPct: 78.4,
    budgetInr: 620000,
    potentialSavingsInr: 60400,
    approvedSavingsInr: 0,
    pendingCount: mockRecommendations.length,
    approvedCount: 0,
    resourceCount: 126,
    underutilizedCount: 8,
    avgCpuPct: 42.8,
    anomalyCount: 3,
    projectedNextMonthInr: 515000,
    latestDay: '2026-12-18'
  },
  spendTrend: mockSpendTrend,
  services: mockServices,
  resources: mockResources,
  recommendations: mockRecommendations.map(r => ({ ...r, status: 'Pending' })),
  anomalies: [
    { id: 1, day: '2026-12-18', service: 'EC2', title: 'Unexpected compute cost spike', description: 'Compute spend increased 22% in ap-south-1.', severity: 'red' },
    { id: 2, day: '2026-12-18', service: 'EC2', title: 'Idle resource detected', description: 'legacy-reporting-vm CPU is at 3%.', severity: 'amber' }
  ]
};

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem(AUTH_STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [active, setActive] = useState('Overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [selectedRec, setSelectedRec] = useState(null);
  const [toast, setToast] = useState('');
  const [range, setRange] = useState('90d');
  const [dashData, setDashData] = useState(FALLBACK_DATA);
  const [dbLive, setDbLive] = useState(false);
  const [dismissedAlerts, setDismissedAlerts] = useState([]);

  const activeAlerts = useMemo(
    () => (dashData.anomalies || []).filter(a => !dismissedAlerts.includes(a.id)),
    [dashData.anomalies, dismissedAlerts]
  );

  const dismissAlert = (id) => {
    setDismissedAlerts(prev => [...prev, id]);
    showToast('Alert acknowledged.');
  };

  const showToast = (t) => {
    setToast(t);
    setTimeout(() => setToast(''), 2800);
  };

  const fetchDashboard = useCallback(async (selectedRange = range) => {
    try {
      const res = await fetch(`${API_BASE}/dashboard?range=${selectedRange}`);
      if (res.ok) {
        const json = await res.json();
        setDashData(json);
        setDbLive(true);
      }
    } catch {
      setDbLive(false);
    }
  }, [range]);

  useEffect(() => {
    if (user) {
      fetchDashboard(range);
    }
  }, [user, range, fetchDashboard]);

  const handleLogin = (loggedInUser) => {
    const { justSignedUp, token, ...sessionUser } = loggedInUser;
    try {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(sessionUser));
      if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    } catch { }
    setUser(sessionUser);
    setActive('Overview');
    showToast(justSignedUp ? `Welcome to CloudWise AI, ${sessionUser.name}!` : `Signed in as ${sessionUser.name}`);
  };

  const handleLogout = () => {
    try {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      localStorage.removeItem(AUTH_TOKEN_KEY);
    } catch { }
    setUser(null);
    setMobileOpen(false);
    setSelectedRec(null);
  };

  const handleUpdateRecStatus = async (id, status) => {
    try {
      const res = await fetch(`${API_BASE}/recommendations/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      if (res.ok) {
        await fetchDashboard(range);
        showToast(`${id} marked as ${status} in PostgreSQL.`);
        return;
      }
    } catch { }

    setDashData(prev => ({
      ...prev,
      recommendations: prev.recommendations.map(r => (r.id === id ? { ...r, status } : r))
    }));
    showToast(`${id} marked as ${status}.`);
  };

  const handleResetApprovals = async () => {
    try {
      const res = await fetch(`${API_BASE}/simulation/reset-approvals`, { method: 'POST' });
      if (res.ok) {
        await fetchDashboard(range);
        showToast('All recommendations reset to Pending in PostgreSQL.');
      }
    } catch { }
  };

  const openApproval = () => setActive('Approval center');

  const page = useMemo(() => {
    switch (active) {
      case 'Billing analytics': return <BillingPage data={dashData} range={range} setRange={setRange} onNotify={showToast} />;
      case 'Resource monitoring': return <ResourcesPage data={dashData} onRefresh={() => { fetchDashboard(range); showToast('Synced latest metrics from PostgreSQL.'); }} />;
      case 'Cost forecasting': return <ForecastPage data={dashData} range={range} setRange={setRange} />;
      case 'AI agent center': return <AgentsPage data={dashData} onRefresh={() => { fetchDashboard(range); showToast('Agent analysis refreshed from PostgreSQL.'); }} onNavigate={setActive} />;
      case 'Recommendations': return <RecommendationsPage data={dashData} onSelect={setSelectedRec} onNotify={showToast} />;
      case 'Approval center': return <ApprovalsPage data={dashData} onUpdateStatus={handleUpdateRecStatus} onResetApprovals={handleResetApprovals} />;
      case 'Reports': return <ReportsPage data={dashData} onNotify={showToast} />;
      case 'Settings': return <SettingsPage />;
      default: return <Dashboard setActive={setActive} openApproval={openApproval} user={user} data={dashData} range={range} setRange={setRange} dbLive={dbLive} alerts={activeAlerts} onDismissAlert={dismissAlert} />;
    }
  }, [active, user, dashData, range, dbLive, activeAlerts]);

  if (!user) {
    return <AuthPage onLogin={handleLogin} />;
  }

  return (
    <div className="app-shell">
      <Sidebar
        active={active}
        setActive={setActive}
        mobileOpen={mobileOpen}
        close={() => setMobileOpen(false)}
        user={user}
        onLogout={handleLogout}
        pendingCount={dashData.summary.pendingCount}
      />
      <main className="main-area">
        <Header active={active} onMenu={() => setMobileOpen(true)} alerts={activeAlerts} onNavigate={setActive} onDismissAlert={dismissAlert} />
        <div className="page-content">
          {page}
          <footer className="footer">
            <span>© 2026 CloudWise AI · Intelligent cloud operations</span>
            <span><i className="status-dot" /> {dbLive ? 'PostgreSQL database live' : 'Demo environment'} <span className="footer-sep">·</span> v1.0.0</span>
          </footer>
        </div>
      </main>
      <DetailModal
        rec={selectedRec}
        close={() => setSelectedRec(null)}
        approve={(rec) => {
          setSelectedRec(null);
          handleUpdateRecStatus(rec.id, 'Approved');
          setActive('Approval center');
        }}
      />
      <ChatWidget data={dashData} onNavigate={setActive} />
      {toast && <div className="toast"><CheckCircle2 size={17} />{toast}</div>}
    </div>
  );
}
