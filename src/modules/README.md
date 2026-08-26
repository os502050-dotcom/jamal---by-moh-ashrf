# Enterprise Scalable Charity ERP Architecture (Jamal Al-Khair Foundation)

This directory implements the professional, micro-frontend inspired **Modular Enterprise Architecture** designed to support offline-first operations, high-performance data delivery, multi-tenant isolation, and Long-Term Support (LTS).

```
/src/modules
├── README.md               # Architecture documentation and roadmap
├── ui/                     # Shared UI Framework & Design Token System
│   └── DesignSystem.tsx    # Elements (Buttons, Inputs, Dialogs, Cards, Badges)
├── store/                  # Central state infrastructure
│   └── useEnterpriseStore.ts # Centralized Zustand reactive store + local cache fallbacks
├── services/               # Modular enterprise API wrappers
│   └── EnterpriseServices.ts # High-level decoupled hooks for Auth, Sync, OCR, & Speech
├── auth/                   # Identity & RBAC governance module
│   ├── components/         # Login Forms, User signup validation blocks
│   └── store/              # Isolated session caches & remember-me flags
├── beneficiaries/          # Beneficiaries & family structures module
│   ├── components/         # Search widgets, support lists, criteria checkers
│   └── hooks/              # Eligibility calculator hooks
├── assistance/             # Aid Request lifecycle module
│   └── components/         # Active forms, priority indicators, seasonal switches
├── workflow/               # Transition and Auditing State Machine
│   └── components/         # Approval Workspace, digital signatures timeline
├── notifications/          # Real-time and offline internal messages dispatching
│   └── components/         # Messenger drawer, system-wide alert banner
├── analytics/              # Dynamic reports and charts rendering
│   └── components/         # Budget bars, seasons allocations, KPIs
├── printing/               # Batch printer and physical receipts engine
│   └── utils/              # PDF export managers
├── fieldResearch/          # Researcher offline lookup module
│   ├── components/         # Integrated bar/QR code lookup tools
│   └── hooks/              # Local IndexedDB auto-saving drafts
├── finance/                # Budget books ledger and seasonal distributions
│   └── components/         # General budget panels, salaries ledgers
└── admin/                  # Administrative Console & System configurations
    └── components/         # Multi-tenant scoping, lockdown logs, diagnostic consoles
```

---

## Architectural Pillars

### 1. Offline-First Synchronization
State loads instantly from local IndexedDB cache buffers (WamaOfflineDB) before opening remote onSnapshot feeds. If connections are dropped or weak, writers queue changes locally with auto-retries, conflicts resolution, and non-blocking sync indicators.

### 2. High-Density State Optimization
Replaces heavy component prop-drilling with atomized Zustand stores (`useEnterpriseStore`). Components selectively subscribe to precise slices, completely bypassing app-wide react rendering flickers.

### 3. Isolated Tenant Sandboxing (RBAC)
Enforces multi-tenant organizational isolation on both local cache storage layers and real-time database feeds matching active corporate credentials.

### 4. Cohesive Design Language
Provides streamlined Arabic typography, tactile hover, transition effects, and predictable layout densities custom designed for field researchers and administrative boards.
