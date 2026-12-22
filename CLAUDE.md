# Plugged — Claude Code Project Guide

## CRITICAL: READ THIS FIRST

Project root: `/Users/killerzworld/Black/plugged`. Run with `npx expo start`.

SDK: **Expo SDK 58** (React Native 0.88, React 19.3, expo-router 58). Must stay Expo Go compatible.
Check `npx expo install --check` before adding or upgrading any package.
DO NOT use `@rnmapbox/maps` (crashes Expo Go). Use `react-native-maps` only.
DO NOT use `@react-navigation/*` directly. Use `expo-router` only.

---

## What this app is

Plugged is a **values-based local business discovery app**. People find businesses
that share their causes (Black-owned, women-owned, LGBTQ+, eco, local, and so on), check in with
photo proof that they actually supported them, and push those businesses up a weekly city board.

### The MVP: 10 features. Build only on these.

1. **Browse by cause**: 5 fixed groups → sub-causes (`constants/causeTagGroups.ts`).
2. **Explore and nearby search**: the `explore` tab; a card list sorted by distance, with a map view.
3. **Community-verified cause tags**: add and vote; tags have a `status` (`DISPUTED` is hidden).
   Every group has an official list of 10 (server `src/services/causeList.ts`, synced and de-duplicated at server start).
   Ownership, Offerings and Community are **fixed** to that list; Practices and Causes also take new user-made tags
   (matched ignoring case and punctuation, and alias spellings merge into the official ones).
4. **Business claiming**: `app/claim-business.tsx`.
5. **Add a business**: `app/add-business.tsx` (geocodes the address; `returnTo=checkin` supported).
6. **Business page**: `app/(tabs)/business/[id].tsx` (causes, info, check-in, today's stories, reviews).
7. **Check-in with proof**: `app/checkin.tsx`. A **camera-only** photo (bag, receipt or product),
   a 200 m location check, and a 24 h story. Rules are in `lib/proof.ts`. It opens as a bottom sheet (see "Check-in sheet").
8. **Points and a weekly city board**: the `leaderboard` tab (businesses, `period: "7d"`, filtered to your city).
9. **Impact profile**: the `profile` tab (points, check-ins, businesses supported, causes, streak).
10. **Follow a cause**: `app/causes.tsx` (FOLLOW_CAUSE / UNFOLLOW_CAUSE).

Also present: email login and sign-up, a short onboarding (`app/(auth)/setup`), settings, and notifications.
Public profiles (`app/(tabs)/user/[id].tsx`, a hidden tab route) have **no user-to-user following**: Plugged is a place to find
places, not a social network. It grows through share links people post on their own social apps (see "Share links").

**Cut from the MVP. Do not re-add without asking:** posts, comments, likes, medals and tiers,
heatmap and extra maps, user leaderboards, City/World scopes, Plugged+ and RevenueCat, incognito,
Google/Apple sign-in, forgot password, promo videos and banners.

### Proof stories
A check-in with a photo calls `createCheckIn`, uploads the photo (`lib/uploadPostMedia.ts`), then
calls `createPost` with `type: "CHECK_IN"`. A story is "live" for 24 h (`isLiveStory`).
Viewer: `app/stories/[businessId].tsx` (`?show=all` plays every check-in, newest first, opened from the business avatar or Proof grid;
with `proofPosts` it shows every kept photo; check-ins without one get a name and date card). Camera only (`takeProofPhoto`), never the gallery.
The viewer uses the app colours: a blue progress bar, a blue ring and "live for Nh" on a live story's poster, the business's round picture top left,
a blue "plug in" pill top right (proof under 72 h; opens `/checkin` with `viaPostId`, using the slide's `postId`), and an outlined business row at the bottom.
A story that came from someone's post shows that original proof photo bottom right (blue outline, "plugged in by Ana"; her face once the photo is gone).
**Kept on the business page:** a story leaves Home (and every other list) after 24 h, but proof posted since
`PERMANENT_PROOF_SINCE` (server `proofService.ts`, 2026-12-01) stays on its business page for good: `Business.proofPosts`
(newest first), shown as the page's "Proof" row: sideways tall 9:16 cards (132×235, the poster's face top right with a blue ring while live,
a play icon on videos, "See all N" opens them as stories). Older proof was posted under
"visible for 24 hours" and stays hidden. Expired videos keep only their still frame (`poster`) once the clip is cleaned up.

**Backend code:** `/Users/killerzworld/Black/pluggedBackend` (Apollo Server + Nexus + Prisma/Postgres;
resolvers in `src/schema.ts`, run `npm run generate:nexus` after schema changes). The server
enforces the proof rules in `src/services/proofService.ts`: `createCheckIn` takes `latitude`/`longitude`
and rejects anything over 200 m away, allows one check-in per business per 12 h, and only accepts a
`CHECK_IN` post within 30 min of a check-in. Expired stories are hidden from every post query, and
proof earns bonus points (`USER_PROOF` / `BUSINESS_PROOF`). Keep `lib/proof.ts` in sync with it.

### Plugs ("came from someone's post")
In the UI this is **plugging someone in**: "plugged in by Ana", "Ana plugged you in", "You plugged Jay into Sample Coffee",
and a **Plugs** stat on the profile (`User.plugsCount`, its own tolerant query).
The blue camera button on a proof post opens `/checkin?businessId=&viaPostId=`. The new proof post stores `viaPostId`
(server: someone else's `CHECK_IN` post at the same business, under 72 h old, else ignored). The original poster gets
`USER_BROUGHT_IN` points and a `VIA_CHECKIN` notification. Posts show a "came from Ana's post" pill with the original's
thumbnail (`Post.via`; its `media` is null once that story expired), and the business page shows `viaCheckinsCount`.
The pill (`components/feed/ViaPill.tsx`) also shows in the story viewer and on your photo in `/checkin`, which gets
`viaName`/`viaMedia` params and a "Checking in from Ana's post" card. Only a check-in with a photo credits the post.
Production adds the `Post.viaPostId` column at server start (`src/services/viaSql.ts`), since its database is only reachable from Render.

### Proof videos
Proof can be a photo or a video of up to 10 s (`MAX_VIDEO_S`), camera only (`takeProofVideo`, medium quality).
`/checkin` has a Photo / Video switch; a video uploads a still frame first (`expo-video-thumbnails`), then the clip with
a progress bar (`uploadPostMediaWithProgress`, XHR to Supabase Storage). Posts carry `mediaType: "VIDEO"` and `poster`.
`ProofVideo` (expo-video) plays muted and looping only while `active`: on Home that's the post on screen while the tab
is focused (one at a time); posts have a sound toggle. Small thumbnails use `thumbnailOf(post)` (the poster for videos).
Stories play videos with sound for 10 s. The server deletes expired videos from the `posts` bucket hourly
(`src/services/videoCleanup.ts`) once Render has `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.

### Verified badge
`lib/verified.ts` (`isVerified`) is the only rule: the owner claimed the business (`claimed`), or at least 3 different people
checked in there and one cause tag is CONFIRMED. `<VerifiedBadge business>` (white check) shows after the name on proof
posts, Recommended cards and business cards, and nowhere when the rule isn't met.

### Explore chips
Two chip rows (`ChipRow noLead`, same chips as Home): the five cause groups (`group:OWNERSHIP`…; no "all" chip, tapping
the chosen chip again shows everything), then smaller (`compact`) list chips, then lists: Top this week (board rank, same query as Board), New (added in 30 days), Verified,
Following. Above the search: "• let's explore, Ana" on the left, the location on the right (like Home).
Recommended cards show today's check-in photos on the image (`LiveCheckins`: up to 3 rounded photos with blue live rings,
then "+N"; tap opens the stories; nothing when no one checked in today). They end with `SupportersRow` (faces, "N supporters", "placed #N"); Near you cards show `RankPill`. No business-type tiles; search covers types.

### Board
`app/(tabs)/leaderboard.tsx`: a podium for the top three (`components/board/Podium.tsx`: first in the middle, raised,
crowned, with an "N points" pill (weekly, as the title says); second left, third right; blue rings and number badges, a gold crown (`C.gold`); first's points in an outlined
pill with a blue dot; second and third show their points in a small pill floating on the top edge of their picture), then rounded rows from #4 with a blue #tag (plus an outlined "+N" for any other tags) and the place in a white circle (black number) on the right. Chips: "Near you" (your city) / "Everywhere"; your city always shows beside the title.
Businesses without a photo use `getAvatarColor(id)`. No chart and no decoration.
Same blue as Home and Explore: `TabHeader dot`, "• most supported this week" with the place on the right, a blue-dot
"Still climbing" title, and a blue dot in a row's details when someone checked in there today.

### Profile
`app/(tabs)/profile.tsx`: `TabHeader title="profile" dot settings` (a gear before the envelope); a round avatar (blue ring and tap-to-watch while your proof
story is live, found from `ALL_BUSINESSES` posts) with a white pencil button floating on its bottom right (Edit profile), name, city. Two big
stats (points, plugged in) and one line for check-ins, businesses and streak. Blue-dot section titles; causes you
supported as blue #tags with counts, causes you follow outlined. Business rows: round avatar, name, a blue #tag with
the details, and "placed #N" when on this week's board (same ranking as Board and Explore). "Businesses you added" uses
Explore's `BusinessCard` (the Near you look).

### Business page
`app/(tabs)/business/[id].tsx` looks like Profile: `TabHeader` titled with the business name (lowercase, `dot`), then a row with a back circle on the left and the city and state on the right (opens maps;
then a red delete circle for whoever added it), a round picture
(blue ring while someone's proof is live today; tap for every check-in as a story), name with `VerifiedBadge`, the type, an outlined "placed #N this week" pill, a blue "Check in" pill and a white Follow / outlined Following pill.
Two big stats (check-ins, plugged in) and one line (followers, today, rating). Blue-dot sections: Supported all time
(stacked faces of everyone who checked in, `SupportersRow`; tap plays every check-in), Causes (separate #tags: blue when confirmed, outlined when pending,
red when disputed; tapping one asks "does this place really stand for this?" Yes / No, and your vote shows as a small check or cross; "Add"
opens the picker). Confirmed causes also show as blue #tags under the description. Reviews ("Write one"; sideways cards: name with a blue dot,
time and "verified visit", then a box with "Rating", gold stars and the text; hold your own review to delete it). Location (the `MiniMap` still tile, the full address, "Get directions"; opens maps). Footer: "added by", then claim.

### Share links
The share button on a proof post (`lib/shareProof.ts`) shares the photo plus a link to `https://plugged-289i.onrender.com/b/:businessId?p=:postId`.
The server renders that public page (`src/services/sharePage.ts`: business, city, confirmed causes, check-ins, Open Graph image,
"Open in Plugged" via `plugged://business/:id`). iOS shares photo and link together; Android asks which one.

### Sign-in and onboarding
More blue here than elsewhere (the user's choice): `app/landing.tsx` has a centred headline with blue last words, three rows of
dashed pills sliding sideways (some solid blue; still under Reduce Motion) and a blue "Get started". Login and sign-up
(`app/(auth)`) share the `Wordmark` (lowercase "plugged" plus blue dot), a blue last word in the heading, `LabeledInput`
with `focusColor={C.checkin}`, blue main pills and dashed blue switch pills. Sign-up asks only name, email, password and 18+.
Onboarding is two steps with blue progress bars: `setup/moreinfo` (photo, "What brings you here?", bio), then
`setup/location` (dashed rings around a blue pin, then a "You're in" card).

### Other screens
Notifications, Edit profile, Add a business, Claim business, Follow causes (`app/causes.tsx`) and Settings share one pattern:
a 40 px outlined back circle, a lowercase Roobert-Heavy title with a blue dot, blue-dot section titles, outlined rounded rows
(radius 22), pill buttons and `LabeledInput` fields. Follow causes: white #tags with a check when followed, outlined with "+"
otherwise; reached from Profile and Settings ("Causes you follow").

### Check-in sheet
`app/checkin.tsx` rises from the bottom with a curved top, a grabber and no outline, over the dimmed screen (tap the strip above it or ✕ to close;
it starts higher on short phones). Blue-dot lowercase "check in" title. The list step opens with this week's top three (`TopCluster`: overlapping
rounded photos, first in the middle, blue number badges; same ranking as the Board; tap one to check in there; hidden while searching), then
"Top this week", then a two-column grid of businesses (round picture, distance or "here" with a blue dot). The proof step pins the blue
"Check in with proof" pill and "Check in without a photo" to the bottom; everything above scrolls only if it doesn't fit.

### Ratings
After a check-in, `app/checkin.tsx` offers an optional 1-5 star step (`createReview`, one review per person per business).
A review is `verified` when its author has checked in there; verified reviews count in full and others at half
(`lib/rating.ts`, mirrored by the server's `src/services/ratingService.ts`, which recalculates `Business.ratings`).
Stars are never shown on proof posts, only on the business page.

---

## Tech stack

| Layer | Tool |
|---|---|
| Framework | Expo SDK 58, React Native 0.88, TypeScript strict (no `any`) |
| Routing | expo-router 58 (file-based). Tabs: feed (Home) · explore · leaderboard (Board) · profile |
| API | **GraphQL** via Apollo Client 4 (`@apollo/client/react` hooks). Queries in `app/apollo/queries`, mutations in `app/apollo/mutations` |
| Backend | `https://plugged-289i.onrender.com` (cold start ~30 s; introspection disabled, so the client queries are the schema reference) |
| Storage | Supabase **storage only**: buckets `pfp`, `posts`, `businesses` (`lib/supabase.ts`, `lib/upload*.ts`) |
| Map | react-native-maps. Never add/remove markers per render (New Arch crash); dim them instead |
| Animations | react-native-reanimated |
| Icons | lucide-react-native + react-native-svg |
| Push | expo-notifications (`lib/pushNotifications.ts`) |

### expo-router 58 / RN 0.88 gotchas
- Tabs: no `initialRouteName` prop; use `export const unstable_settings = { initialRouteName: "feed" }`.
- The custom tab bar gets `{ state, descriptors, emitter, navigateToTab, insets }` (types from `expo-router/tabs`).
- `StatusBar` has no `backgroundColor`/`translucent`. `ViewToken` → `ListViewToken`. ScrollView ref type: `ScrollViewInstance`.

---

## Fonts — ALREADY LOADED, use these always

The app uses **Roobert TRIAL** loaded in `app/_layout.tsx`.
Never use system fonts. Never use `fontWeight` strings in StyleSheet objects —
use explicit `fontFamily` instead.

```ts
// Font family reference
'Roobert-Light'    // weight 300
'Roobert-Regular'  // weight 400 / normal
'Roobert-Medium'   // weight 500
'Roobert-SemiBold' // weight 600
'Roobert-Bold'     // weight 700 / bold
'Roobert-Heavy'    // weight 800+

// CORRECT usage in StyleSheet
title: {
  fontFamily: 'Roobert-Bold',
  fontSize: 28,
  letterSpacing: -0.8,
}

// WRONG — never do this
title: {
  fontWeight: '700',
  fontSize: 28,
}
```

---

## Theme / colors — existing context

- Theme context lives in `contexts/theme.tsx`
- `useColors()` hook returns the `C` object used across all screens
- Design tokens: `constants/colors.ts`, `constants/typography.ts`, `constants/layout.ts`

### Updated color tokens — replace constants/colors.ts with this

```ts
// constants/colors.ts
export const dark = {
  bg:          '#000000',
  bg2:         '#111111',
  bg3:         '#1A1A1A',
  border:      '#222222',
  border2:     '#2A2A2A',
  txt:         '#FFFFFF',
  txt2:        'rgba(255,255,255,0.50)',
  txt3:        'rgba(255,255,255,0.25)',
  txt4:        'rgba(255,255,255,0.12)',
  accent:      '#FFFFFF',
  accentInv:   '#000000',
  card:        '#111111',
  card2:       '#1A1A1A',
  input:       '#111111',
  inputBorder: '#222222',
  pill:        'rgba(255,255,255,0.08)',
  pillBorder:  'rgba(255,255,255,0.14)',
  danger:      '#FF3B30',
}

export const light = {
  bg:          '#FFFFFF',
  bg2:         '#F5F5F5',
  bg3:         '#EBEBEB',
  border:      '#E0E0E0',
  border2:     '#D0D0D0',
  txt:         '#000000',
  txt2:        'rgba(0,0,0,0.50)',
  txt3:        'rgba(0,0,0,0.25)',
  txt4:        'rgba(0,0,0,0.12)',
  accent:      '#000000',
  accentInv:   '#FFFFFF',
  card:        '#F5F5F5',
  card2:       '#EBEBEB',
  input:       '#F5F5F5',
  inputBorder: '#E0E0E0',
  pill:        'rgba(0,0,0,0.06)',
  pillBorder:  'rgba(0,0,0,0.12)',
  danger:      '#FF3B30',
}

export type Theme = typeof dark
```

### Updated typography tokens — replace constants/typography.ts with this

```ts
// constants/typography.ts
export const type = {
  appName: { fontFamily: 'Roobert-Bold',     fontSize: 26, letterSpacing: -1.0 },
  h1:      { fontFamily: 'Roobert-Bold',     fontSize: 28, letterSpacing: -0.8 },
  h2:      { fontFamily: 'Roobert-Bold',     fontSize: 22, letterSpacing: -0.6 },
  h3:      { fontFamily: 'Roobert-SemiBold', fontSize: 17, letterSpacing: -0.4 },
  h4:      { fontFamily: 'Roobert-SemiBold', fontSize: 15, letterSpacing: -0.3 },
  body:    { fontFamily: 'Roobert-Regular',  fontSize: 14, lineHeight: 20 },
  bodySm:  { fontFamily: 'Roobert-Regular',  fontSize: 13, lineHeight: 18 },
  label:   { fontFamily: 'Roobert-Medium',   fontSize: 11, letterSpacing: 0.06 },
  labelSm: { fontFamily: 'Roobert-SemiBold', fontSize: 10, letterSpacing: 0.08 },
  caption: { fontFamily: 'Roobert-Regular',  fontSize: 11 },
  num:     { fontFamily: 'Roobert-Bold',     fontSize: 22, letterSpacing: -0.6 },
  numLg:   { fontFamily: 'Roobert-Bold',     fontSize: 36, letterSpacing: -1.5 },
}
```

### Updated layout tokens — replace constants/layout.ts with this

```ts
// constants/layout.ts
import { StyleSheet } from 'react-native'

export const layout = {
  screenPadding: 22,
  cardPadding:   16,
  cardRadius:    14,
  pillRadius:    20,
  inputHeight:   46,
  inputRadius:   12,
  btnHeight:     50,
  btnRadius:     14,
  tabBarHeight:  72,
  borderWidth:   StyleSheet.hairlineWidth,
  gap: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 },
}
```

---

## Visual design system — this is the look to achieve

### Current look (Dec 2026): soft, rounded social cards
The user chose this direction from a Clubhouse screenshot. It overrides conflicting specs further down.
Use the style only: never Clubhouse's name, logo, icons or artwork.
- **Tabs:** four, icons only: Home (`feed`), Explore, Board (`leaderboard`), Profile. A floating "check in" pill
  sits above them (`components/ui/CustomTabBar.tsx`). Tab screens pad their scroll content by `layout.tabClearance`.
- **Check-in** is a bottom sheet at `app/checkin.tsx` (route `/checkin`, `transparentModal`), not a tab. See "Check-in sheet".
- **Headers:** `TabHeader`: a big lowercase title; on the right an invite envelope, the bell, a list/map pill (Explore only, `mapToggle`)
  and your ringed avatar (`RingAvatar`, also the Profile tab icon). The pill sets the `view=map` route param (`useMapView()`).
  Topics use `ChipRow` ("for you" first, an icon per chip from `constants/causeIcons.ts`). Home has one row of group chips; no sub-tag row.
- **One map only:** Explore is the only tab with a map. Home and Board are lists, so the app reads as "find and check in",
  not a maps app. Don't add maps to other tabs.
- **Cards:** filled with `C.card`, no outline or shadow, 10 px side margin, 8 px apart, `cardRadiusLg` (30).
  `BusinessCard` shows cause, name and distance on the left and `AvatarCluster` on the right.
  The cluster shows real check-ins only; never invent people or counts.
- **Proof posts** (`components/feed/ProofPost.tsx`): no card behind them. A large square rounded photo carries the cause
  (top left, a frosted `Glass` pill with a blue dot and white text), share and a blue "plug in" camera pill (top right; the camera opens `/checkin?businessId=`), who took it (bottom left) and a `MiniMap` of the business (bottom right,
  opens the maps app). Business name, picture, place, distance and supporter faces sit underneath.
- **Explore** opens as a searchable card list. The header's list/map pill switches to `ExploreMap`; search and
  topics apply to both. The map fills the screen behind the floating controls; the tabs stay, a fixed
  panel above them (`layout.mapPanelHeight`) lists spots, and the check-in button floats above that (route param `view=map`) that swipe sideways; the spot in view is the highlighted pin. Filtered-out pins are faded, never removed. The user page has a small map header. The business page has no map: its address opens the maps app.
- **Shapes:** pill buttons and chips, squircle avatars (`<Avatar>` or `squircle(size)`), photo cards `photoRadius`.
- **Colour:** dark only (no light/dark switch; `useTheme()` is always dark): black with warm charcoal cards. The accent is
  black or white. Red (`C.danger`) and blue (`C.checkin`, #1877F2, white text and icon) are the only other colours. Blue has one meaning, "check in, proof, live now": the check-in button, live story rings, the unread badge, the highlighted Explore map pin, the dots in the cause pill and before the location on proof posts the dots after the Home and Explore titles (`TabHeader dot`), before "welcome back" and Explore's section titles, and on the glass badge of Explore's Recommended cards. Never use it for chips, toggles, links or decoration.

**The aesthetic:** iOS 18-inspired. Pure black and white only. No color accents.
No gradients. No shadows. No glow. Hierarchy is built entirely through opacity,
weight, and spacing. Clean, sleek, modern.

> Some specs below (venue pins, hotspot cards, friend rows, the Plugged+ paywall) come from the
> earlier nightlife concept. Apply their *styling* to the business equivalents and skip anything cut from the MVP.

### Dynamic Island
- Position absolute, top 12, horizontally centered
- Width 108, height 30, borderRadius 16
- bg = theme.bg, border: hairlineWidth in theme.border
- Left: time string — Roobert-SemiBold, fontSize 11, letterSpacing -0.2
- Right: battery bar shape

### App bar
- "plugged®" wordmark — Roobert-Bold, fontSize 26, letterSpacing -1.0
- Right side: notification bell (with white pip dot) + avatar circle
- Notification button: 32px circle, bg=card, border hairlineWidth
- Avatar: 32px circle, bg=card2, border 1.5px accent

### Map zone (210px height)
- `react-native-maps` MapView with `customMapStyle` (dark/light)
- `PROVIDER_GOOGLE` on Android
- `showsUserLocation={true}`, no compass, no scale, no buildings
- `rotateEnabled={false}`, `pitchEnabled={false}`
- Venue pins as custom Marker children (not default pins):
  - **Primary pin:** white pill bubble (bg=accent, text=accentInv),
    pulsing live dot, venue name + count, 2px white tail pointing down
  - **Secondary pin:** dark pill bubble (bg=card2, border hairlineWidth),
    static dot, venue name + count, faded tail
- Bottom-left city pill: bg=card, border hairlineWidth, live pulsing dot,
  city name in txt, count in txt3

### Section headers
- Left: title Roobert-Bold 16px letterSpacing -0.4, txt color
  + optional LiveChip inline (animated pulsing dot + "live" label)
- Right: "See all" in txt3, fontSize 12
- Padding: 14 top, screenPadding horizontal, 8 bottom

### Live chip
- bg=card, border hairlineWidth, borderRadius 10, padding 2 8
- Animated dot (opacity 1→0.25→1, 1200ms withRepeat)
- Label: Roobert-Medium, fontSize 10, txt color

### Hotspot cards (horizontal scroll)
- Width 130, borderRadius 16, bg=card, border hairlineWidth
- Image area: 80px tall, bg=card2
- Rank badge in bottom-left: bg=pill, border=pillBorder, borderRadius 7,
  Roobert-Bold fontSize 9
- Venue name: Roobert-SemiBold, fontSize 12, letterSpacing -0.2, txt
- Area: Roobert-Regular, fontSize 10, txt3
- Count: Roobert-Medium, fontSize 10, txt, with 4px dot bullet

### Friend rows
- FlexRow, gap 10, paddingVertical 10, hairlineWidth border bottom
- Avatar 36px circle, bg=card2
  - Active: 1.5px accent ring with 2px gap (inner border trick)
  - Inactive: ring at opacity 0.2
- Name: Roobert-Medium, fontSize 13, letterSpacing -0.2, txt
- Location string: Roobert-Regular, fontSize 11, txt3
- Right: chevron button (28px circle bg=card) or time string txt4

### Venue hero (check-in screen)
- 200px tall, position relative, overflow hidden
- Architectural SVG cityscape at ~28% opacity inside
- Linear gradient overlay bottom-to-top (theme.bg → transparent, 60% start)
- Back button top-left: 32px circle, bg=rgba(255,255,255,0.10) dark /
  rgba(0,0,0,0.08) light, border hairlineWidth
- Bottom content: pill tags row, venue name h1, distance string txt3

### Stat blocks
- FlexRow, gap 2, 3 equal flex-1 blocks
- Each: bg=card, border hairlineWidth, borderRadius 12, padding 12 centered
- Number: Roobert-Bold, fontSize 22, letterSpacing -0.6, txt
- Label: Roobert-SemiBold, fontSize 9, UPPERCASE, letterSpacing 0.06, txt3

### Vibe grid (4 items, 1 row or 2×2)
- Each: borderRadius 11, border hairlineWidth, bg=card, padding 9
- Default: bg=card, label txt3
- **Selected:** bg=accent, borderColor=accent, label=accentInv
- Emoji: fontSize 15. Label: Roobert-Medium, fontSize 9
- NO emoji in production — replace with SVG icons for the 4 vibe states

### Buttons
- **Primary:** bg=accent, text=accentInv, height 50, borderRadius 14,
  Roobert-Bold fontSize 15 letterSpacing -0.3, activeOpacity 0.82
- **Secondary:** bg=transparent, border hairlineWidth in border color,
  same height/radius, text=txt, Roobert-SemiBold fontSize 13
- **Small action:** height 32, borderRadius 9, Roobert-SemiBold fontSize 12

### Input fields
- Height 46, borderRadius 12, border hairlineWidth in inputBorder
- bg=input, Roobert-Regular fontSize 14, color=txt
- placeholderTextColor=txt3
- Focus: borderColor switches to accent

### Post bar
- FlexRow, gap 7, padding 0 screenPadding 12
- Input: flex 1, height 40, borderRadius 10, bg=card, border hairlineWidth
- "Post" button: height 40, borderRadius 10, bg=accent, text=accentInv,
  Roobert-Bold fontSize 12

### Post items
- bg=card, borderRadius 12, padding 10 12
- Name: Roobert-SemiBold fontSize 12, txt
- Time: Roobert-Regular fontSize 10, txt4
- Content: Roobert-Regular fontSize 12, txt2, lineHeight 1.4

### Leaderboard rows
- FlexRow, gap 10, paddingVertical 9, hairlineWidth border bottom
- Rank number: Roobert-SemiBold fontSize 13, txt3 (white for #1)
- Avatar 36px: bg=card2, border hairlineWidth
  - #1: 1.5px accent ring
- Name: Roobert-Medium fontSize 13, letterSpacing -0.2, txt
- Detail: Roobert-Regular fontSize 11, txt3
- Points: Roobert-Bold fontSize 15, letterSpacing -0.3, txt
- "You" row: bg=card2, border hairlineWidth border2, borderRadius 12,
  padding 9 12 (no bottom border)

### Progress card
- bg=card, border hairlineWidth, borderRadius 14, padding 12 14
- Label: Roobert-SemiBold 10px UPPERCASE letterSpacing 0.07, txt4
- "840 pts" left, "need 1,200" right in txt3
- Progress bar: bg=border, borderRadius 3, height 4, fill bg=accent
- Hint text: Roobert-Regular fontSize 11, txt4

### Profile hero
- Avatar 72px, borderRadius 999, bg=card, border 2px accent
- Initials: Roobert-Bold fontSize 24, txt
- Display name: Roobert-Bold fontSize 20, letterSpacing -0.6, txt
- @handle + city: Roobert-Regular fontSize 13, txt3
- Badge row: 4 badges, 34px square, borderRadius 10, bg=card,
  border hairlineWidth. Locked = opacity 0.25. SVG icon 16px stroke inside

### Streak tracker
- 8 equal-flex bars, height 4, borderRadius 2, gap 5
- Filled: bg=accent. Empty: bg=border, border hairlineWidth border2
- Day labels below: Roobert-Regular fontSize 9, txt4

### Setting rows
- FlexRow, gap 12, paddingVertical 11, hairlineWidth border bottom
- Icon square: 30px, borderRadius 8, bg=card2, border hairlineWidth
  - SVG icon 14px stroke inside
- Title: Roobert-Medium fontSize 13, txt
- Subtitle: Roobert-Regular fontSize 11, txt3
- Right: "›" in txt4 opacity 0.2, OR Toggle component

### Toggle switches
- Size 42×24, borderRadius 12
- On: bg=accent. Off: bg=border2
- Knob: 18×18, borderRadius 9, absolute
  - On: right 3, bg=accentInv
  - Off: left 3, bg=txt3
- Animated with withTiming 150ms

### Segmented control
- FlexRow, bg=card, border hairlineWidth, borderRadius 10, padding 3
- Each segment: flex 1, borderRadius 7, padding 6
  - Active: bg=accent, text=accentInv, Roobert-SemiBold
  - Inactive: bg=transparent, txt3, Roobert-Medium
- fontSize 11

### Tab bar
- Height 72, border top hairlineWidth
- BlurView tint=dark/light, intensity 80, absoluteFill behind
- Active icon/label: accent color. Inactive: txt3
- Labels: Roobert-Medium, fontSize 9
- Center + button: 46px circle, bg=accent, border 3px bg color,
  raised 14px above bar, icon=accentInv

### Plugged+ paywall
- Eyebrow chip: bg=card, border hairlineWidth, dot + "UPGRADE" text
- Title: "plugged+" Roobert-Bold 28px letterSpacing -1, txt,
  "+" slightly transparent
- Feature list rows (same style as setting rows)
- Monthly/Annual segmented toggle
- Price: Roobert-Bold 36px letterSpacing -1.5, "/mo" in txt3 fontSize 13
- "Get Plugged+" primary button full width
- Footer: "Restore · Terms · Privacy" txt4 fontSize 9

### OR divider
- FlexRow, gap 10, marginVertical 10
- Line: flex 1, height hairlineWidth, bg=border
- "or": Roobert-Regular fontSize 12, txt3

### Social sign-in buttons
- Height 46, borderRadius 12, border hairlineWidth inputBorder, bg=input
- FlexRow center, gap 9
- Brand SVG logo 16×16, label Roobert-Medium fontSize 14, txt

---

## Routing — expo-router only

```tsx
// CORRECT
import { useRouter, useLocalSearchParams, Link } from 'expo-router'
import { Stack, Tabs } from 'expo-router'

// WRONG — never do this
import { useNavigation } from '@react-navigation/native'
```

---

## Animations — reanimated v3 only

```tsx
// CORRECT
import Animated, {
  useSharedValue, useAnimatedStyle,
  withTiming, withRepeat, withSequence
} from 'react-native-reanimated'

// WRONG
import { Animated } from 'react-native'
```

---

## Icons — lucide-react-native for standard, react-native-svg for custom

```tsx
// Standard icons — lucide-react-native (already installed)
import { Bell, Search, ChevronRight } from 'lucide-react-native'
<Bell size={20} color={C.txt} strokeWidth={1.5} />

// Custom SVG icons — react-native-svg
import Svg, { Path, Circle } from 'react-native-svg'
function HomeIcon({ color, size = 20 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"
        stroke={color} strokeWidth={1.5}
        strokeLinecap="round" strokeLinejoin="round"
      />
    </Svg>
  )
}
```

---

## StyleSheet rules

```tsx
// CORRECT — static in StyleSheet, dynamic inline only
const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    padding: 16,
    borderWidth: StyleSheet.hairlineWidth,
  }
})
<View style={[styles.card, { backgroundColor: C.card, borderColor: C.border }]} />

// WRONG
<View style={{ borderRadius: 14, padding: 16, backgroundColor: C.card }} />
```

---

## .env (never print or commit values)

```
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
EXPO_PUBLIC_MAPBOX_TOKEN=
```

---

## NEVER install or use these

```
@rnmapbox/maps             ← crashes Expo Go, already excluded
@react-navigation/native   ← use expo-router only
expo-app-loading           ← removed, use expo-splash-screen
expo-permissions           ← removed, use module-specific APIs
Constants.manifest         ← removed, use Constants.expoConfig
nativewind / tailwind / twrnc / className ← removed (its file watcher crashed Metro); StyleSheet only
fontWeight strings in StyleSheet ← use fontFamily: 'Roobert-X' instead
hardcoded hex colors in components ← always use C.xxx from useColors()
inline style objects for static values ← always StyleSheet.create
```

---

## Code rules — enforced on every file

1. All static styles in `StyleSheet.create` — dynamic values inline only
2. All colors from `useColors()` — never hardcode hex
3. All fonts use `fontFamily: 'Roobert-X'` — never `fontWeight` strings
4. Icons: `lucide-react-native` for standard, `react-native-svg` for custom
5. No third-party UI libraries — all components built from scratch
6. All components export typed `Props` interface
7. All components accept `style?: ViewStyle` for layout overrides
8. All async functions: `try/catch` with error + loading state
9. Loading: opacity pulse via `useSharedValue` + `withRepeat`
10. `TouchableOpacity` with `activeOpacity={0.82}` always
11. `FlatList` for any list that could exceed 5 items
12. `StyleSheet.hairlineWidth` for ALL borders — never `0.5` or `1`
13. No `any` types — use `unknown` and narrow
14. Import order: React → React Native → Expo → third-party → `@/` internal
15. No emoji in production UI — use SVG icons

---

## How to respond to requests

**"Build the [screen] screen"**
→ Complete `.tsx` file + every new component it needs.
Uses `useColors()` from `contexts/theme.tsx`, Roobert fonts,
the existing Apollo/GraphQL queries in `app/apollo/`. Paste-ready.

**"Create the [component] component"**
→ Full file: Props interface, all variants, dark/light via useColors(),
StyleSheet with Roobert fonts, JSDoc usage example at top.

**"Write the [hook] hook"**
→ Complete hook: TypeScript types, Supabase calls, error/loading states.

**"Scaffold [feature]"**
→ All files the feature needs: screen + components + hook + store slice.

**"Update [existing screen] to match the new design"**
→ Rewrite the full file with new visual system (Roobert fonts, updated
color tokens, new component specs) while preserving existing logic and
Supabase/Apollo integration.

Always complete. Never partial. Always Expo Go compatible. Always SDK 58.
Always Roobert fonts. Always useColors() for every color value.