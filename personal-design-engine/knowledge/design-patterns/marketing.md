# Marketing / Landing Page Patterns

## When to use
Product landing pages, marketing sites, pricing pages, campaign pages, portfolios.

## Default direction
- **Layout**: strong hero with one clear value proposition, a concrete visual/product proof, single primary CTA repeated at logical scroll points. Section rhythm 64–120px vertical spacing. Max content width 1120–1280px.
- **Hierarchy**: display type 40–72px for hero (clamp for responsive), body 16–18px, generous line-height 1.5–1.6. One dominant focal point per section; avoid competing gradients and decorations.
- **Density**: low-medium; breathing room is appropriate here. Don't transfer marketing spacing into app UI.
- **Visual craft**: real product screenshots/illustrations over generic abstract blobs; intentional imagery; at most one accent color; restrained gradients only if brand demands, never gradient text.
- **Trust**: testimonials/logos only if real (never fabricate); clear pricing; FAQ; footer with legal.
- **Performance & a11y**: optimize images (WebP/AVIF, width/height set), lazy-load below-fold, maintain contrast over images with scrims.

## Anti-patterns
- Generic "hero + 3 identical feature cards + CTA" with no product-specific proposition.
- Cream background + serif italic accent + pill buttons default template without rationale.
- Purple/blue gradient plastered on everything; emoji icons.
- Unverifiable claims, fake metrics, placeholder text.
- Layout shift from unsized media; low-contrast text over hero images.

## Research
Use `pde search "<audience + mood>" --design-system` and curated packs (`pde search "landing"`), but choose direction based on product type & audience. Marketing may be bolder; keep app surfaces consistent with the brand tokens.
