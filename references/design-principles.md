# Visual craft review

Use these checks on rendered work. Start from the visit, the words and the available photographs. A type scale, spacing system or colour ratio is a tool. Never distort the business to satisfy a quota.

## 1. Composition and attention

Look for a strong first impression at a quarter of the intended size. Trace what pulls the eye next and where it rests. If everything shouts, reduce the competing item before enlarging the title. If everything floats, establish a shared edge or baseline. Deliberate empty space can bind a group, protect a subject or give a line of type scale. A gap that separates an action from its explanation is usually a mistake.

**Reject every plain or disguised copy/visual split in the opening.** A self-contained headline, pitch and CTA next to a replaceable photograph, illustration, screen, product mockup or pile of prints is the same composition at 50/50, 60/40 or reversed. A ribbon, offset, slight overlap, inventive font or unusual image cannot rescue it. If replacing the artwork would leave a ready-made landing page, start over. On a phone, reject a simple restack that loses the idea. A genuine comparison of two subjects or a practical table lower down is a different task.

Try an unexpected point of view, an image that interrupts the reading rhythm at a meaningful point, or letting information take the full frame. Do not select from a fixed menu of hero shapes.

## 2. Type with a voice

- Set a short specimen with the real name, its required glyphs, apostrophes, longest word, body text and numerals. Compare letter shapes, spacing and the tone of a full sentence. Check the actual downloaded weights and italic cuts. One expressive family can be enough.
- Decide exactly where the eye should pause. Tune tracking and leading using the awkward pair, comma and descender at actual size. Protect the joins in names, last short words, units and addresses. Use fluid sizing, short purposeful line breaks and comfortable reading widths. Check again at the narrowest and intermediate screen.
- Start body copy near 16–18px with 1.5 line height and a measure around 45–68 characters on wide screens. Keep essential phone labels at least 12px. Use tabular numerals for comparisons. Size display text by the shape and reading distance of these words. Large type has to earn the space it consumes.
- Choose a small consistent spacing scale. Align optic edges of headings, images, text and buttons. Tighten groups of related information and give changes of subject room. Allow a small optical correction for curved letters. Leave room below masked text for descenders.

## 3. Colour and material

Begin with visible evidence such as light, signage, product packaging or a physical surface. Define a ground and ink, then decide which role, if any, needs an additional colour. Test the result beside the most colourful photo, in the densest section and on the quietest screen. The CTA must remain easy to find even in greyscale. Check contrast on actual rendered surfaces including hover and focus. Use in-gamut `oklch()`. Keep --ground and --ink defined and opaque.

A near-monochrome layout, a brand with multiple inks or an unchanged light level can all be right. Watch for unrelated accents fighting for attention and automatic changes of background at each section. If a graphic motif is justified, apply its logic to a real layout decision. Delete gratuitous strokes, stickers, grain, shadows, frames and fake technical labels. Do not invent marks, mascots, crests or logos.

## 4. Direct the photographs

Read the image at its native ratio. Choose what has to remain visible, where the eye looks or the action leads, and where text could safely sit. Test the intended crop with actual output dimensions.

| Material | Design move | Check |
|---|---|---|
| One strong shot | Give it one decisive role. Let type, evidence and practical details carry the rest | No second default use of the same scene |
| Only small or soft files | Keep images smaller than their usable resolution or omit them. Build around excellent type and verified content | No stretched banner or invented substitute |
| Strong series | Pair different scales or stages. Keep related comparisons aligned | Each frame adds new information. Edit near-duplicates out |
| Busy or mixed light | Change framing, put text on its own surface or use an unoccupied area | No dark wash to force readability. Check the highlight under the smallest label |
| No images | Use the shape of the name, service, schedule or inventory to organise the composition | A credible page without placeholder imagery or made-up facts |

Use sharp originals with ≥1000 usable pixels for large frames and enough for their final width. A wide source may leave very few pixels after a tall crop. Inspect `prep-images.py` output. Choose a different frame, source or smaller placement before upscaling. Use distinct good photos across initial views when available. Check signs, hands, products and faces for awkward cuts. Use separate mobile art direction where required. Keep alt text specific. Match captions and photos through state changes.

## 5. Edit the language and interface together

Use the words a visitor would use. Put the specific offer and location where they can be understood at a glance. A single clear sentence usually suffices. Name the action after what it actually does. For example, use “See the schedule” for a schedule and “Check availability” for a request without a confirmed booking. Remove redundant kickers, category slogans, repeated names and decorative counters. Avoid fake status dots, button-shaped static data, templated hero link bars and highlighted italic words as an automatic signature.

## 6. Earn every interaction

Choose the smallest useful gesture. Keep the result visible together with its control and make the return obvious. If a visitor needs only opening times, an accessible disclosure or existing schedule flow can be the entire interaction. Never hide essential information just to add a widget. A motion study must explain a transition, relationship or change of state. Read the unanimated experience first. Keep native scrolling, instant keyboard focus and the reduced-motion version complete.

## 7. Compose again for the phone

- What survives the move to portrait? Preserve the identifying relationship, even if its location changes. Recut the photo, rewrite the line breaks and move the action into reach. A clear vertical sequence is appropriate when intentionally composed.
- Show a readable subject, relevant context and main action at the start. Give short screens their own hierarchy. Reduce chrome, remove decoration or move secondary content below the fold before shrinking the type. Avoid forcing every opening to 100svh. A glimpse of the next section can invite scrolling if it reads as deliberate.
- Check 320×568 and 390×844, then 768×1024, 1280×720 and 1440×900. Look for broken words, stranded punctuation, clipped descenders, focal subjects lost under headers and stretched gaps. At tablet width choose the breakpoint where the content actually stops working.
- Keep fixed chrome lean. Aim for 44×44px targets, at most three prominent actions in a bar, safe-area padding and unobstructed final content. Remove a redundant bottom bar. Inspect a thumb tap, its visible result and the route back. Essential information must work without hover.
