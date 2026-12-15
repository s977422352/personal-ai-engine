# Mobile UI Patterns

## When to use
Mobile web, React Native, Flutter, native iOS/Android, mini-programs.

## Direction
- **Touch targets**: ≥ 44×44pt (iOS) / 48×48dp (Android); spacing ≥ 8dp between targets.
- **Navigation**: bottom tab bar ≤ 5 primary destinations; predictable back; deep links; safe-area insets.
- **Layout**: single-column, thumb-zone aware primary actions (bottom sheets/action bars), sticky headers that don't eat viewport; avoid horizontal page scroll.
- **Density**: medium; essential info visible without excessive scrolling; progressive disclosure for secondary details.
- **Typography**: body ≥ 16px equivalent for readability; respect dynamic type / font scaling.
- **Feedback**: touch states (pressed/ripple), loading indicators, offline/error handling, pull-to-refresh where conventional.

## Platform
- iOS: HIG conventions, SF font, swipe-back, modal sheets.
- Android: Material 3 adaptive, edge-to-edge with insets, system back gesture.
- Cross-platform (Flutter/RN): adopt one platform's interaction language consistently or adapt per-platform; don't mix iOS and Android navigation conventions randomly.

## Verification
- Test at small (360×800) and large (430×932) viewports, landscape if relevant, with long text and font scaling.
- Real device/emulator screenshots for native/Flutter; browser emulation alone is insufficient for native-feel claims.

## Anti-patterns
- Desktop hover interactions on touch devices.
- Bottom nav with >5 items or tiny tap targets.
- Text < 12px, fixed-height rows that clip with large fonts.
- Keyboard covering inputs; missing safe-area padding.
