import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Cloud,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  User,
  Building2
} from 'lucide-react';

export const DUMMY_USER = {
  name: 'Alex Smith',
  email: 'alex.smith@acme-cloud.io',
  workspace: 'Acme Corporation',
  role: 'Cloud administrator'
};

const API_BASE = 'http://127.0.0.1:8000/api';
const USERS_STORAGE_KEY = 'cloudwise_dummy_users';

function getStoredUsers() {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveStoredUser(user) {
  try {
    const users = getStoredUsers().filter((u) => u.email.toLowerCase() !== user.email.toLowerCase());
    users.push(user);
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export default function AuthPage({ onLogin }) {
  const [mode, setMode] = useState('signin'); // 'signin' | 'signup'
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  // Sign In fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);

  // Sign Up additional fields
  const [fullName, setFullName] = useState('');
  const [workspace, setWorkspace] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
  };

  const handleDummyLogin = async () => {
    setError('');
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: DUMMY_USER.email, password: 'demo1234' })
      });
      if (res.ok) {
        const data = await res.json();
        onLogin({ ...data.user, token: data.token, isDemo: true });
        return;
      }
    } catch {
      // Fallback if backend is unreachable
    }
    onLogin({
      ...DUMMY_USER,
      isDemo: true
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Please enter a valid work email address.');
      return;
    }

    if (password.length < 4) {
      setError('Password must be at least 4 characters.');
      return;
    }

    if (mode === 'signin') {
      try {
        const res = await fetch(`${API_BASE}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail, password })
        });
        const data = await res.json();
        if (res.ok) {
          onLogin({ ...data.user, token: data.token, isDemo: true });
          return;
        }
        setError(data.detail || 'Invalid email or password.');
        return;
      } catch {
        setError('Cannot reach backend at http://127.0.0.1:8000. Please ensure FastAPI is running.');
        return;
      }
    }

    // Sign Up flow
    const cleanName = fullName.trim();
    if (cleanName.length < 2) {
      setError('Please enter your full name.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    const orgName = workspace.trim() || 'Acme Corporation';
    try {
      const res = await fetch(`${API_BASE}/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: cleanName, email: cleanEmail, workspace: orgName, password })
      });
      const data = await res.json();
      if (res.ok) {
        onLogin({ ...data.user, token: data.token, isDemo: true, justSignedUp: true });
        return;
      }
      setError(data.detail || 'Could not create account.');
      return;
    } catch {
      setError('Cannot reach backend at http://127.0.0.1:8000. Please ensure FastAPI is running.');
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-aside">
        <div className="brand auth-brand">
          <div className="brand-mark">
            <Cloud size={21} />
            <span />
          </div>
          <div>
            <b>
              cloudwise<span> AI</span>
            </b>
            <small>INTELLIGENT CLOUD OPS</small>
          </div>
        </div>

        <div className="auth-hero">
          <div className="auth-pill">
            <Sparkles size={13} />
            <span>Multi-agent FinOps platform</span>
          </div>
          <h1>Take control of your cloud spend with autonomous intelligence.</h1>
          <p>
            Monitor utilization, forecast monthly budgets, and review AI-generated cost optimizations before any change touches production.
          </p>

          <div className="auth-highlights">
            <div className="auth-highlight-item">
              <CheckCircle2 size={16} />
              <div>
                <b>₹60,400 average monthly savings</b>
                <span>Identified across idle VMs, storage tiers, and rightsizing</span>
              </div>
            </div>
            <div className="auth-highlight-item">
              <ShieldCheck size={16} />
              <div>
                <b>Human-in-the-loop governance</b>
                <span>Every infrastructure recommendation requires explicit approval</span>
              </div>
            </div>
          </div>
        </div>

        <div className="auth-aside-foot">
          <span>
            <i className="status-dot" /> Demo environment ready
          </span>
          <span>v1.0.0</span>
        </div>
      </div>

      <div className="auth-main">
        <div className="auth-card">
          <div className="auth-mobile-brand">
            <div className="brand-mark">
              <Cloud size={19} />
              <span />
            </div>
            <b>
              cloudwise<span> AI</span>
            </b>
          </div>

          <div className="auth-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              className={`auth-tab ${mode === 'signin' ? 'active' : ''}`}
              onClick={() => switchMode('signin')}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              className={`auth-tab ${mode === 'signup' ? 'active' : ''}`}
              onClick={() => switchMode('signup')}
            >
              Sign up
            </button>
          </div>

          <div className="auth-header">
            <h2>{mode === 'signin' ? 'Welcome back' : 'Create your workspace'}</h2>
            <p>
              {mode === 'signin'
                ? 'Sign in to access your CloudWise AI dashboard.'
                : 'Start managing cloud costs and optimization approvals in seconds.'}
            </p>
          </div>

          {error && (
            <div className="auth-error" role="alert">
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}

          <form className="auth-form" onSubmit={handleSubmit} noValidate>
            {mode === 'signup' && (
              <>
                <label className="auth-field">
                  <span>Full name</span>
                  <div className="auth-input-wrap">
                    <User size={15} />
                    <input
                      type="text"
                      placeholder="Alex Smith"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      autoComplete="name"
                    />
                  </div>
                </label>

                <label className="auth-field">
                  <span>Workspace / Organization</span>
                  <div className="auth-input-wrap">
                    <Building2 size={15} />
                    <input
                      type="text"
                      placeholder="Acme Corporation"
                      value={workspace}
                      onChange={(e) => setWorkspace(e.target.value)}
                      autoComplete="organization"
                    />
                  </div>
                </label>
              </>
            )}

            <label className="auth-field">
              <span>Work email</span>
              <div className="auth-input-wrap">
                <Mail size={15} />
                <input
                  type="email"
                  placeholder="alex.smith@acme-cloud.io"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                />
              </div>
            </label>

            <label className="auth-field">
              <span>Password</span>
              <div className="auth-input-wrap">
                <Lock size={15} />
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder={mode === 'signin' ? 'Enter your password' : 'Create a password (min. 4 chars)'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                />
                <button
                  type="button"
                  className="auth-eye-btn"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </label>

            {mode === 'signup' && (
              <label className="auth-field">
                <span>Confirm password</span>
                <div className="auth-input-wrap">
                  <Lock size={15} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                  />
                </div>
              </label>
            )}

            {mode === 'signin' && (
              <div className="auth-row-meta">
                <label className="auth-checkbox">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                  />
                  <span>Keep me signed in</span>
                </label>
                <button
                  type="button"
                  className="text-action"
                  onClick={() => {
                    setEmail(DUMMY_USER.email);
                    setPassword('demo1234');
                    setError('');
                  }}
                >
                  Fill demo credentials
                </button>
              </div>
            )}

            <button type="submit" className="btn btn-primary auth-submit">
              <span>{mode === 'signin' ? 'Sign in to dashboard' : 'Create dummy account'}</span>
              <ArrowRight size={15} />
            </button>
          </form>

          <div className="auth-divider">
            <span>or</span>
          </div>

          <button type="button" className="btn btn-secondary auth-demo-btn" onClick={handleDummyLogin}>
            <Sparkles size={15} />
            <span>Continue with Demo Account (Alex Smith)</span>
          </button>

          <div className="auth-demo-note">
            <ShieldCheck size={14} />
            <span>
              Dummy login enabled · Demo credentials: <b>{DUMMY_USER.email}</b> / <b>demo1234</b>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
