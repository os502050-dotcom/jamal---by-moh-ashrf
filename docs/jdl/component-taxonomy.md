# JDL Component Taxonomy

This is the official classification and responsibility map. It does not define or implement React components.

## Foundations

Tokens, typography roles, icons, direction, focus, density, formatting, responsive behavior, portal layering, and accessibility utilities. Foundations have no business meaning.

## Inputs

Field, Input, Textarea, Select/Combobox, Checkbox, Radio, Switch, Date/Time, Number, Currency, Search, File, OTP, and composed FieldGroup. Inputs own interaction and accessibility; validation schemas and business rules remain outside them.

## Buttons and actions

Button, IconButton, ButtonGroup, SplitButton, Link, and destructive/approval action presentation. Variants express hierarchy (`primary`, `secondary`, `quiet`, `danger`), not arbitrary colors.

## Navigation

App navigation, Sidebar, Header, Breadcrumb, Tabs, Pagination, Stepper, BackLink, Menu, and permission-aware route presentation. Navigation consumes centralized route metadata; it does not determine authorization.

## Feedback

Alert, InlineMessage, Toast, Progress, Spinner, Skeleton, EmptyState, ErrorState, ForbiddenState, Offline/StaleState, ValidationSummary, and Confirmation. Feedback states use one message contract and request ID support.

## Data display

Text, Badge/Status, Avatar, DefinitionList, Card, Table, RecordList, KPI, Timeline, AuditEvent, Calendar, and formatted date/number/currency/identifier. They accept safe view models, never raw persistence models.

## Overlays

Dialog, AlertDialog, Drawer, Popover, Tooltip, Menu surface, and Command/Search surface. Overlays share focus, dismissal, portal direction, scroll-lock, and layering rules.

## Layout

ApplicationShell, Page, PageHeader, Section, Stack, Inline, Grid, Container, SplitView, ActionBar, FormLayout, and PrintLayout. Layout primitives use logical properties only.

## Charts

ChartContainer, Legend, Tooltip, Axis formatting, KPI trend, Bar/Line/Area/Pie only where appropriate, Heatmap, and accessible data alternative. Visualization components never embed business aggregation.

## Workflow

WorkflowHeader, StateBadge, AllowedActions, Step/Stage indicator, ApprovalPanel, AssignmentPanel, TransitionDialog, Timeline, and AuditTrail. They visualize server-authoritative states and permissions; they never invent transitions.

## Enterprise

DataTable, FilterBar, SavedView, BulkActionBar, ColumnManager, ExportAction, DateRange, OrganizationContext, PermissionBoundary, and RequestState. These patterns prioritize traceability, density, and safe bulk behavior.

## Print

PrintDocument, PrintHeader/Footer, PageBreak, SignatureBlock, ApprovalBlock, DataTablePrint, and sensitivity classification. Print artifacts have separate QA and must preserve RTL/bidi.

## Accessibility

VisuallyHidden, LiveRegion, SkipLink, FocusScope, FocusReturn, AccessibleDescription, and Announcer. These are infrastructure, not optional variants.

## Dependency direction

Foundations → primitives (inputs/actions/data/layout/feedback) → composites (navigation/overlays/charts) → patterns (workflow/enterprise/print) → screen templates → product screens. Lower layers never import product modules, route-specific code, Firebase, Server V2 DTOs, or business authorization logic.

## Acceptance contract for future components

Every component must document anatomy, semantic tokens, variants, states, content rules, keyboard behavior, ARIA, RTL behavior, responsive behavior, reduced motion, forced colors, test matrix, and deprecation status before production adoption.
