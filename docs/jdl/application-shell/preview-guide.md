# Isolated Preview Guide

Import `ApplicationShellPreview` explicitly from `src/app-shell/preview`. It uses local fixtures, performs no network access, and is not exported from `src/app-shell/index.ts`. Host it only in a developer-controlled preview or test harness; do not add it to production navigation. Exercise collapse, mobile drawer, keyboard search, permission-limited fixtures, offline banners, and unknown routes.
