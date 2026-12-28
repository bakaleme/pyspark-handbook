//! Narrow vs wide transformations: narrow work stays inside each partition;
//! wide work shuffles rows across the network and starts a new stage.
//! 44 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct NarrowVsWideMedia, "media");

pub const WIDTH: usize = 1920;
pub const HEIGHT: usize = 1080;

const FONT: &str = "DM Sans";
const WEIGHT: u16 = 500;
const BG: &str = "#fbfaf7";
const INK: &str = "#17191b";
const INK_2: &str = "#40464e";
const MUTED: &str = "#757b84";
const ACCENT: &str = "#d94f0b";
const ACCENT_SOFT: &str = "#fdf0e7";
const PANEL: &str = "#ffffff";
const BORDER: &str = "#d2cdc1";
const SUCCESS: &str = "#0f766e";
const SUCCESS_SOFT: &str = "#e7f5f2";
const INDIGO: &str = "#3b4a6c";
const INDIGO_SOFT: &str = "#eef0fb";

const DURATION: f32 = 44.0;

const KEY_LABELS: [&str; 3] = ["A", "B", "C"];
const KEY_FILLS: [&str; 3] = [ACCENT_SOFT, SUCCESS_SOFT, INDIGO_SOFT];
const KEY_STROKES: [&str; 3] = [ACCENT, SUCCESS, INDIGO];

// Keys in the four input partitions, three rows each. Every key appears four
// times in total, so each key's output partition receives exactly four rows.
const INPUT_KEYS: [[usize; 3]; 4] = [[0, 1, 2], [1, 0, 2], [2, 0, 1], [0, 2, 1]];

const IN_XS: [f32; 4] = [150.0, 575.0, 1000.0, 1425.0];
const OUT_XS: [f32; 3] = [150.0, 710.0, 1270.0];

pub struct NarrowVsWideVideo<'a> {
    pub media: &'a NarrowVsWideMedia,
    pub title: String,
}

impl<'a> NarrowVsWideVideo<'a> {
    pub fn new(media: &'a NarrowVsWideMedia, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for NarrowVsWideVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("NarrowVsWideVideo").field("title", &self.title).finish()
    }
}

/// Captions are timed in seconds; the active one is drawn at the bottom.
fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "Start with four partitions. Each row lives in exactly one of them."),
        (5.5, "Narrow: filter, select and withColumn work inside each partition."),
        (11.0, "No row crosses the network. Everything stays in one stage."),
        (16.5, "Wide: groupBy and joins need rows with the same key together."),
        (22.0, "Spark writes each row to a new partition by its key: a shuffle."),
        (28.5, "All rows with key A land in one partition, key B in another."),
        (33.5, "That network trip is a stage boundary, and the expensive part."),
        (38.5, "Narrow stays put. Wide moves data. Both are normal — know the cost."),
    ];
    let mut current = captions[0].1;
    for (start, text) in captions {
        if seconds >= *start {
            current = text;
        }
    }
    current
}

struct MoveRow {
    partition: usize,
    row: usize,
    key: usize,
    slot: usize,
    progress: f32,
    sx: f32,
    sy: f32,
    dx: f32,
    dy: f32,
}

impl Video for NarrowVsWideVideo<'_> {
    const FPS: usize = 30;
    const WIDTH: usize = WIDTH;
    const HEIGHT: usize = HEIGHT;
    const BACKGROUND_COLOR: Color = Color::WHITE;

    fn duration(&self) -> Duration<'_> {
        Duration::Seconds(DURATION)
    }

    fn audio(&self) -> AudioMap<'_> {
        AudioMap::none()
    }

    fn render_frame<'a>(&'a self, frame: Frame, _ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds();
        let ease = Easing::EaseOut;
        let spring = Easing::Spring { mass: 1.0, stiffness: 160.0, damping: 22.0 };

        let title_in = frame.animate(&fframes::timeline!(at 0.1 => 0.9, animate 0.0_f32 => 1.0, ease));
        let panels_in = frame.animate(&fframes::timeline!(at 0.5 => 1.5, animate 0.0_f32 => 1.0, ease));
        let chip_in = frame.animate(&fframes::timeline!(at 0.9 => 1.6, animate 0.0_f32 => 1.0, ease));
        let add_col = frame.animate(&fframes::timeline!(at 7.0 => 7.9, animate 0.0_f32 => 1.0, ease));
        let wide_in = frame.animate(&fframes::timeline!(at 16.3 => 17.1, animate 0.0_f32 => 1.0, ease));
        let out_in = frame.animate(&fframes::timeline!(at 17.0 => 18.0, animate 0.0_f32 => 1.0, spring));
        let shuffle = frame.animate(&fframes::timeline!(at 19.0 => 31.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let summary_in = frame.animate(&fframes::timeline!(at 36.2 => 37.2, animate 0.0_f32 => 1.0, ease));
        let fade_out = frame.animate(&fframes::timeline!(at 43.1 => 43.9, animate 1.0_f32 => 0.0, Easing::EaseIn));

        let diagram_op = 1.0 - summary_in;

        // Per-panel entrance with a small stagger, applied to panels and rows.
        let panel_ops: Vec<f32> = (0..4)
            .map(|index| {
                let start = index as f32 * 0.12;
                ((panels_in - start) / (1.0 - start)).clamp(0.0, 1.0) * diagram_op
            })
            .collect();

        // Compute source and destination positions, and the travel progress of
        // each of the twelve rows.
        let mut seen = [0usize; 3];
        let mut moves: Vec<MoveRow> = Vec::new();
        for p in 0..4 {
            for r in 0..3 {
                let key = INPUT_KEYS[p][r];
                let slot = seen[key];
                seen[key] += 1;
                let sx = IN_XS[p] + 190.0;
                let sy = 290.0 + 68.0 + r as f32 * 56.0 + 22.0;
                let dx = OUT_XS[key] + 250.0;
                let dy = 620.0 + 68.0 + slot as f32 * 52.0 + 21.0;
                let index = p * 3 + r;
                let stagger = index as f32 * 0.022;
                let progress = ((shuffle - stagger) / (1.0 - stagger)).clamp(0.0, 1.0);
                moves.push(MoveRow { partition: p, row: r, key, slot, progress, sx, sy, dx, dy });
            }
        }

        let input_panels: Vec<_> = (0..4)
            .map(|index| {
                let op = panel_ops[index];
                let x = IN_XS[index];
                let y = 290.0 + (1.0 - op) * 20.0;
                fframes::svgr!(
                    <g opacity={op}>
                        <rect x={x} y={y} width={380.0} height={250.0} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <text x={x + 24.0} y={y + 44.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK}>{format!("partition {index}")}</text>
                        <text x={x + 356.0} y={y + 44.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED} text-anchor="end">"3 rows"</text>
                    </g>
                )
            })
            .collect();

        let source_rows: Vec<_> = moves
            .iter()
            .map(|m| {
                let x = IN_XS[m.partition] + 24.0;
                let y = 290.0 + 68.0 + m.row as f32 * 56.0;
                let opacity = panel_ops[m.partition] * (1.0 - m.progress);
                let fill = KEY_FILLS[m.key];
                let stroke = KEY_STROKES[m.key];
                let label = KEY_LABELS[m.key];
                let tag_op = add_col * (1.0 - wide_in);
                let row_number = m.partition * 3 + m.row + 1;
                fframes::svgr!(
                    <g opacity={opacity}>
                        <rect x={x} y={y} width={332.0} height={44.0} rx={10.0} fill={fill} stroke={stroke} stroke-width={1.8} />
                        <circle cx={x + 26.0} cy={y + 22.0} r={9.0} fill={stroke} />
                        <text x={x + 46.0} y={y + 30.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={INK}>{label}</text>
                        <text x={x + 82.0} y={y + 30.0} font-family={FONT} font-size={20.0} font-weight={WEIGHT} fill={MUTED}>{format!("row {row_number}")}</text>
                        <text x={x + 318.0} y={y + 30.0} font-family={FONT} font-size={18.0} font-weight={WEIGHT} fill={ACCENT} text-anchor="end" opacity={tag_op}>"+ new col"</text>
                    </g>
                )
            })
            .collect();

        let output_panels: Vec<_> = (0..3)
            .map(|key| {
                let x = OUT_XS[key];
                let y = 620.0 + (1.0 - out_in) * 20.0;
                let label = KEY_LABELS[key];
                fframes::svgr!(
                    <g opacity={out_in * diagram_op}>
                        <rect x={x} y={y} width={500.0} height={290.0} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <circle cx={x + 36.0} cy={y + 36.0} r={11.0} fill={KEY_STROKES[key]} />
                        <text x={x + 58.0} y={y + 45.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK}>{format!("key {label}")}</text>
                        <text x={x + 476.0} y={y + 45.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED} text-anchor="end">"4 rows"</text>
                    </g>
                )
            })
            .collect();

        let dest_rows: Vec<_> = moves
            .iter()
            .map(|m| {
                let x = OUT_XS[m.key] + 24.0;
                let y = 620.0 + 68.0 + m.slot as f32 * 52.0;
                let appear = (m.progress * m.progress).clamp(0.0, 1.0) * diagram_op;
                let fill = KEY_FILLS[m.key];
                let stroke = KEY_STROKES[m.key];
                let label = KEY_LABELS[m.key];
                let row_number = m.partition * 3 + m.row + 1;
                fframes::svgr!(
                    <g opacity={appear}>
                        <rect x={x} y={y} width={452.0} height={42.0} rx={10.0} fill={fill} stroke={stroke} stroke-width={1.8} />
                        <circle cx={x + 26.0} cy={y + 21.0} r={9.0} fill={stroke} />
                        <text x={x + 46.0} y={y + 29.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={INK}>{label}</text>
                        <text x={x + 82.0} y={y + 29.0} font-family={FONT} font-size={20.0} font-weight={WEIGHT} fill={MUTED}>{format!("row {row_number}")}</text>
                    </g>
                )
            })
            .collect();

        let dots: Vec<_> = moves
            .iter()
            .filter_map(|m| {
                if m.progress <= 0.001 || m.progress >= 0.999 {
                    return None;
                }
                let p = m.progress;
                let control_x = (m.sx + m.dx) / 2.0;
                let cx = (1.0 - p) * (1.0 - p) * m.sx + 2.0 * (1.0 - p) * p * control_x + p * p * m.dx;
                let cy = (1.0 - p) * (1.0 - p) * m.sy + 2.0 * (1.0 - p) * p * 560.0 + p * p * m.dy;
                let opacity = ((p.min(1.0 - p)) * 40.0).clamp(0.0, 1.0);
                let label = KEY_LABELS[m.key];
                Some(fframes::svgr!(
                    <g opacity={opacity}>
                        <circle cx={cx} cy={cy} r={19.0} fill={KEY_STROKES[m.key]} />
                        <text x={cx} y={cy + 7.0} font-family={FONT} font-size={20.0} font-weight={WEIGHT} fill={PANEL} text-anchor="middle">{label}</text>
                    </g>
                ))
            })
            .collect();

        let narrow_chip = fframes::svgr!(
            <g opacity={chip_in * (1.0 - wide_in)}>
                <rect x={1210.0} y={100.0} width={560.0} height={62.0} rx={31.0} fill={SUCCESS_SOFT} stroke={SUCCESS} stroke-width={2.0} />
                <text x={1490.0} y={140.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"NARROW  ·  no shuffle  ·  one stage"</text>
            </g>
        );
        let wide_chip = fframes::svgr!(
            <g opacity={chip_in * wide_in}>
                <rect x={1210.0} y={100.0} width={560.0} height={62.0} rx={31.0} fill={ACCENT_SOFT} stroke={ACCENT} stroke-width={2.0} />
                <text x={1490.0} y={140.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"WIDE  ·  shuffle  ·  new stage"</text>
            </g>
        );

        // Closing comparison cards.
        let summary_y = 320.0 + (1.0 - summary_in) * 20.0;
        let narrow_card = fframes::svgr!(
            <g opacity={summary_in}>
                <rect x={150.0} y={summary_y} width={780.0} height={420.0} rx={18.0} fill={PANEL} stroke={SUCCESS} stroke-width={2.0} />
                <text x={196.0} y={summary_y + 70.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={SUCCESS}>"NARROW"</text>
                <text x={196.0} y={summary_y + 128.0} font-family={FONT} font-size={42.0} font-weight={WEIGHT} fill={INK}>"filter · select · withColumn"</text>
                <line x1={196.0} y1={summary_y + 160.0} x2={884.0} y2={summary_y + 160.0} stroke={BORDER} stroke-width={2.0} />
                <text x={196.0} y={summary_y + 232.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK_2}>"·  works inside each partition"</text>
                <text x={196.0} y={summary_y + 292.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK_2}>"·  no rows cross the network"</text>
                <text x={196.0} y={summary_y + 352.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK_2}>"·  one stage — cheap and fast"</text>
            </g>
        );
        let wide_card = fframes::svgr!(
            <g opacity={summary_in}>
                <rect x={990.0} y={summary_y} width={780.0} height={420.0} rx={18.0} fill={PANEL} stroke={ACCENT} stroke-width={2.0} />
                <text x={1036.0} y={summary_y + 70.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={ACCENT}>"WIDE"</text>
                <text x={1036.0} y={summary_y + 128.0} font-family={FONT} font-size={42.0} font-weight={WEIGHT} fill={INK}>"groupBy · join · distinct"</text>
                <line x1={1036.0} y1={summary_y + 160.0} x2={1724.0} y2={summary_y + 160.0} stroke={BORDER} stroke-width={2.0} />
                <text x={1036.0} y={summary_y + 232.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK_2}>"·  rows move to a new partition by key"</text>
                <text x={1036.0} y={summary_y + 292.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK_2}>"·  shuffle across the network"</text>
                <text x={1036.0} y={summary_y + 352.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK_2}>"·  new stage boundary — the expensive part"</text>
            </g>
        );

        let caption = caption_at(t);

        fframes::svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" viewBox={format!("0 0 {WIDTH} {HEIGHT}")} width={WIDTH} height={HEIGHT}>
                <rect width={WIDTH} height={HEIGHT} fill={BG} />
                <g opacity={fade_out}>
                    <text x={150.0} y={150.0} font-family={FONT} font-size={64.0} font-weight={WEIGHT} fill={INK} opacity={title_in}>
                        "Narrow vs wide transformations"
                    </text>
                    <rect x={150.0} y={180.0} width={(120.0 * title_in).max(0.5)} height={6.0} rx={3.0} fill={ACCENT} />

                    {narrow_chip}
                    {wide_chip}

                    <g opacity={diagram_op}>
                        {input_panels}
                        {output_panels}
                    </g>
                    {source_rows}
                    {dest_rows}
                    {dots}

                    {narrow_card}
                    {wide_card}
                </g>

                <g>
                    <rect x={0.0} y={HEIGHT as f32 - 150.0} width={WIDTH} height={150.0} fill={BG} opacity={0.94} />
                    <text x={WIDTH as f32 / 2.0} y={HEIGHT as f32 - 62.0} font-family={FONT} font-size={40.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">
                        {caption}
                    </text>
                </g>
            </svg>
        )
    }
}
