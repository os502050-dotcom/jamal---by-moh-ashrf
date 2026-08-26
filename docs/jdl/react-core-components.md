# React Design System — Core Component Reference

This reference documents the first JDL React components exported from `src/design-system`. All examples assume `JdlProvider` at the isolated design-system boundary. Product screens have not been migrated.

## Button

**Props:** native button props plus `variant`, `size`, `loading`, `loadingLabel`, `leadingIcon`, `trailingIcon`. Variants: `primary`, `secondary`, `quiet`, `danger`; sizes: `sm`, `md`, `lg`.

**States:** default, hover, pressed, focus-visible, disabled, loading. Loading disables activation, sets `aria-busy`, and announces its label. Defaults to `type="button"`; refs forward to the native button.

```tsx
<Button variant="primary" loading={saving} loadingLabel="جارٍ الحفظ">حفظ التغييرات</Button>
```

RTL places leading/trailing content by DOM semantics. Icons are decorative inside labelled buttons.

## IconButton

**Props:** required `aria-label`, `icon`, `variant`, `size`, `loading`, `directionality`, and native button props. `directionality="directional"` mirrors only in RTL. Disabled/loading behavior matches Button; refs forward.

```tsx
<IconButton aria-label="الانتقال إلى التالي" icon={<ArrowIcon />} directionality="directional" />
```

The accessible name is mandatory at TypeScript level. Target size remains at least 44×44px.

## Input

**Props:** native input props plus `inputSize` and `validationState` (`default`, `invalid`, `valid`). It inherits id, required, disabled, invalid, hint and error descriptions from `Field`, while explicit native/ARIA props remain supported. Ref forwards to the native input.

```tsx
<Field id="name" label="الاسم" hint="اكتب الاسم الكامل" required><Input autoComplete="name" /></Field>
```

Input text remains 16px for mobile usability. RTL is inherited; technical values should use `BidiIsolate` or an explicit LTR scope.

## Textarea

Uses the Input contract with native textarea props and block-axis resizing. It supports sizes, validation, disabled, Field integration, and ref forwarding.

```tsx
<Field label="ملاحظات" error={error}><Textarea rows={5} /></Field>
```

## Checkbox

**Props:** native checkbox props plus required `label`, optional `description`, and `inputSize`. It is a native checkbox with a 44px interaction region, keyboard Space behavior, accessible label wrapping, disabled state, and forwarded ref.

```tsx
<Checkbox label="تضمين السجلات المؤرشفة" description="ستظهر في النتائج الحالية فقط" />
```

## Radio

Uses the same labelled choice contract as Checkbox with a native radio input. Group radios through the native `name` attribute and provide a visible group label/fieldset in consuming forms.

```tsx
<Radio name="decision" value="approve" label="اعتماد" />
```

## Switch

**Props:** controlled/uncontrolled `checked`/`defaultChecked`, `onCheckedChange`, required `label`, optional `description`, `inputSize`, and compatible button props. It uses a native button with `role="switch"`, `aria-checked`, labelled/described relationships, Space/Enter behavior, and ref forwarding.

```tsx
<Switch checked={enabled} onCheckedChange={setEnabled} label="تفعيل الإشعارات" />
```

The thumb uses logical inline positioning and reverses movement in RTL. Use Switch for immediate on/off settings, not selection or confirmation.

## Spinner

**Props:** `size`, localized `label`, and span attributes. It exposes `role="status"` and an accessible name. Sizes: `sm`, `md`, `lg`. Reduced-motion policy suppresses continuous animation while preserving the status.

```tsx
<Spinner label="جارٍ تحميل الطلب" />
```

## Skeleton

**Props:** `variant` (`text`, `rectangle`, `circle`), `lines` (bounded to 1–8), localized `label`, and div attributes. Decorative shapes are hidden; the group exposes one loading status. It must approximate final geometry and never replace durable error/empty feedback.

```tsx
<Skeleton variant="text" lines={3} label="جارٍ تحميل البيانات" />
```

## Label

**Props:** native label props plus `requiredIndicator` and `optionalText`. Use `htmlFor`, or use through Field. A required marker is visual only while the associated control carries the native required state.

```tsx
<Label htmlFor="code" optionalText="اختياري">الرمز</Label>
```

## Field

**Props:** `id`, `label`, `hint`, `error`, `required`, `disabled`, `optionalText`, and container props. It supplies a stable field context, connects label/control, merges hint/error IDs into `aria-describedby`, and exposes errors as alerts.

```tsx
<Field label="البريد الإلكتروني" error="أدخل بريدًا صالحًا"><Input type="email" /></Field>
```

One Field owns one primary control. Complex groups require later enterprise form patterns.

## Link

**Props:** native anchor props plus `variant` (`default`, `subtle`, `danger`), `size`, `disabled`, and leading/trailing icons. Disabled links remove `href`, leave the tab order, prevent activation, and expose `aria-disabled`. Refs forward.

```tsx
<Link href="/requests" variant="default">عرض طلبات المساعدة</Link>
```

Use directional icons with the explicit icon mirroring foundation when direction carries meaning. Link text names the destination.

## Shared accessibility and RTL notes

- All interactive controls use native keyboard behavior and visible focus tokens.
- Disabled and loading are programmatic, not opacity-only.
- Logical CSS properties govern inline/block direction.
- `DirectionProvider` defaults to RTL and can isolate LTR examples.
- `BidiIsolate` is required for IDs, emails, URLs, phone numbers, and technical/numeric spans.
- `VisuallyHidden` is exported as accessibility infrastructure.
- All components honor reduced motion and forced-color behavior through the shared stylesheet.
