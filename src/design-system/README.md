# Jamal React Design System

This isolated package is the first executable layer of JDL. Import its public API from `src/design-system`, wrap isolated usage in `JdlProvider`, and use semantic component props rather than raw style values.

## Structure

- `tokens/`: typed reference and semantic tokens.
- `theme/`: light theme context/provider and token resolver.
- `foundations/`: direction, bidi, icon, keyboard, and field accessibility helpers.
- `components/`: core reusable components only.
- `hooks/`: reduced-motion and controlled-state utilities.
- `providers/`: composed JDL provider.
- `styles/`: token variables and component layers.
- `testing/`: test setup, renderer, and focused suites.

This phase deliberately has no Product screen imports, Firebase dependency, Server V2 dependency, dark mode, theme switcher, Sidebar, Header, Login, or Dashboard integration.
