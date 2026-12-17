// Text styles use Roobert (the brand font) rather than SF Pro — SF Pro is
// licensed for use on Apple platforms only and can't be legally bundled
// cross-platform. What we adopt from Apple's Human Interface Guidelines is
// the *named type scale* (Large Title, Title 1/2/3, Headline, Body, etc —
// sizes/weights/hierarchy), just rendered in Roobert instead of SF Pro.
// Use fontFamily explicitly in StyleSheet — do not rely on fontWeight strings.

// ─── HIG named scale (iOS default Dynamic Type sizes, non-scaling) ───────────
export const type = {
  largeTitle: { fontSize: 34, fontFamily: 'Roobert-Bold',     letterSpacing: -0.9, lineHeight: 41 },
  title1:     { fontSize: 28, fontFamily: 'Roobert-Bold',     letterSpacing: -0.7, lineHeight: 34 },
  title2:     { fontSize: 22, fontFamily: 'Roobert-Bold',     letterSpacing: -0.4, lineHeight: 28 },
  title3:     { fontSize: 20, fontFamily: 'Roobert-SemiBold', letterSpacing: -0.3, lineHeight: 25 },
  headline:   { fontSize: 17, fontFamily: 'Roobert-SemiBold', letterSpacing: -0.2, lineHeight: 22 },
  body:       { fontSize: 17, fontFamily: 'Roobert-Regular',  letterSpacing: -0.2, lineHeight: 22 },
  callout:    { fontSize: 16, fontFamily: 'Roobert-Regular',  letterSpacing: -0.1, lineHeight: 21 },
  subheadline:{ fontSize: 15, fontFamily: 'Roobert-Regular',  letterSpacing: -0.1, lineHeight: 20 },
  footnote:   { fontSize: 13, fontFamily: 'Roobert-Regular',  letterSpacing: 0,    lineHeight: 18 },
  caption1:   { fontSize: 12, fontFamily: 'Roobert-Regular',  letterSpacing: 0,    lineHeight: 16 },
  caption2:   { fontSize: 11, fontFamily: 'Roobert-Medium',   letterSpacing: 0.06, lineHeight: 13 },

  // ── Legacy keys — kept unchanged so existing screens don't shift size
  // underneath them. New/redesigned screens should prefer the HIG names
  // above; these remain for the compact, denser UI text already tuned to
  // these exact values throughout the app.
  appName: { fontSize: 26, fontFamily: 'Roobert-Bold',     letterSpacing: -1.0 },
  h1:      { fontSize: 28, fontFamily: 'Roobert-Bold',     letterSpacing: -0.8 },
  h2:      { fontSize: 20, fontFamily: 'Roobert-Bold',     letterSpacing: -0.6 },
  h3:      { fontSize: 16, fontFamily: 'Roobert-SemiBold', letterSpacing: -0.3 },
  bodySm:  { fontSize: 13, fontFamily: 'Roobert-Regular',  lineHeight: 18 },
  label:   { fontSize: 11, fontFamily: 'Roobert-Medium',   letterSpacing: 0.06 },
  labelSm: { fontSize: 10, fontFamily: 'Roobert-SemiBold', letterSpacing: 0.08 },
  num:     { fontSize: 22, fontFamily: 'Roobert-Bold',     letterSpacing: -0.6 },
  numLg:   { fontSize: 36, fontFamily: 'Roobert-Bold',     letterSpacing: -1.5 },
  caption: { fontSize: 11, fontFamily: 'Roobert-Regular' },
}
