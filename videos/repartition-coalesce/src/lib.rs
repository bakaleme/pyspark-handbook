//! Repartition vs Coalesce: a full shuffle versus a local merge.
//! 48 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Transform, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct RepartitionCoalesceMedia, "media");

pub const WIDTH: usize = 1920;
pub const HEIGHT: usize = 1080;
const UNIT: f32 = HEIGHT as f32 / 1080.0;

const FONT: &str = "DM Sans";
const WEIGHT: u16 = 500;
const BG: &str = "#fbfaf7";
const INK: &str = "#17191b";
const MUTED: &str = "#757b84";
const ACCENT: &str = "#d94f0b";
const ACCENT_SOFT: &str = "#fdf0e7";
const PANEL: &str = "#ffffff";
const BORDER: &str = "#d2cdc1";
const SUCCESS: &str = "#0f766e";
const SUCCESS_SOFT: &str = "#e6f2f0";

const DURATION: f32 = 48.0;

pub struct RepartitionCoalesceVideo<'a> {
    pub media: &'a RepartitionCoalesceMedia,
    pub title: String,
}

impl<'a> RepartitionCoalesceVideo<'a> {
    pub fn new(media: &'a RepartitionCoalesceMedia, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for RepartitionCoalesceVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("RepartitionCoalesceVideo").field("title", &self.title).finish()
    }
}

/// Captions are timed in seconds; the active one is drawn at the bottom.
fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "Six partitions with uneven row counts."),
        (5.5, "repartition(3) shuffles every row across the network."),
        (13.5, "All rows are redistributed, so the result is even."),
        (20.5, "coalesce(3) merges neighbouring partitions instead."),
        (28.0, "Rows move only locally: no shuffle, no network."),
        (35.5, "Same 3 partitions, but the sizes stay uneven."),
        (42.0, "repartition: even and expensive. coalesce: cheap and uneven."),
    ];
    let mut current = captions[0].1;
    for (start, text) in captions {
        if seconds >= *start {
            current = text;
        }
    }
    current
}

struct RowSpec {
    from: (f32, f32),
    to: (f32, f32),
    delay: f32,
}

const SRC_Y: f32 = 250.0;
const SRC_W: f32 = 220.0;
const SRC_H: f32 = 200.0;
const SRC_X0: f32 = 175.0;
const SRC_GAP: f32 = 50.0;

const TGT_Y: f32 = 680.0;
const TGT_W: f32 = 440.0;
const TGT_H: f32 = 200.0;
const TGT_X0: f32 = 230.0;
const TGT_GAP: f32 = 70.0;

fn src_x(i: usize) -> f32 {
    SRC_X0 + i as f32 * (SRC_W + SRC_GAP)
}

fn tgt_x(i: usize) -> f32 {
    TGT_X0 + i as f32 * (TGT_W + TGT_GAP)
}

const COUNTS: [usize; 6] = [5, 1, 4, 2, 3, 1];

impl Video for RepartitionCoalesceVideo<'_> {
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
        let spring = Easing::Spring { mass: 1.0, stiffness: 160.0, damping: 22.0 };
        let ease = Easing::EaseOut;

        let title_in = frame.animate(&fframes::timeline!(at 0.1 => 0.9, animate 0.0_f32 => 1.0, ease));
        let src_in = frame.animate(&fframes::timeline!(at 0.6, animate 0.0_f32 => 1.0, spring));
        let src_out = frame.animate(&fframes::timeline!(at 37.0 => 37.8, animate 1.0_f32 => 0.0, Easing::EaseIn));
        let fade_out = frame.animate(&fframes::timeline!(at 47.0 => 47.8, animate 1.0_f32 => 0.0, Easing::EaseIn));

        // Repartition phase: a full shuffle.
        let rep_in = frame.animate(&fframes::timeline!(at 4.2 => 5.0, animate 0.0_f32 => 1.0, ease));
        let rep_out = frame.animate(&fframes::timeline!(at 19.6 => 20.4, animate 1.0_f32 => 0.0, Easing::EaseIn));
        let rep_op = rep_in * rep_out;
        let rep_travel = frame.animate(&fframes::timeline!(at 6.5 => 15.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));

        // Coalesce phase: a local merge.
        let co_in = frame.animate(&fframes::timeline!(at 21.0 => 21.8, animate 0.0_f32 => 1.0, ease));
        let co_out = frame.animate(&fframes::timeline!(at 35.6 => 36.4, animate 1.0_f32 => 0.0, Easing::EaseIn));
        let co_op = co_in * co_out;
        let co_travel = frame.animate(&fframes::timeline!(at 23.5 => 32.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));

        // Summary card.
        let summary_in = frame.animate(&fframes::timeline!(at 37.6, animate 0.0_f32 => 1.0, spring));

        // Build the row specs: source grid -> target grid.
        let mut rep_rows: Vec<RowSpec> = Vec::new();
        let mut index = 0usize;
        for (p, &count) in COUNTS.iter().enumerate() {
            for r in 0..count {
                let col = (r % 2) as f32;
                let line = (r / 2) as f32;
                let from = (src_x(p) + 36.0 + col * 76.0, SRC_Y + 92.0 + line * 36.0);
                let target = index % 3;
                let slot = index / 3;
                let to = (
                    tgt_x(target) + 40.0 + (slot % 4) as f32 * 96.0,
                    TGT_Y + 96.0 + (slot / 4) as f32 * 44.0,
                );
                rep_rows.push(RowSpec { from, to, delay: (index % 6) as f32 * 0.05 });
                index += 1;
            }
        }

        let mut co_rows: Vec<RowSpec> = Vec::new();
        let mut pair_slot = [0usize; 3];
        for (p, &count) in COUNTS.iter().enumerate() {
            let target = p / 2;
            for r in 0..count {
                let col = (r % 2) as f32;
                let line = (r / 2) as f32;
                let from = (src_x(p) + 36.0 + col * 76.0, SRC_Y + 92.0 + line * 36.0);
                let slot = pair_slot[target];
                pair_slot[target] += 1;
                let to = (
                    tgt_x(target) + 40.0 + (slot % 4) as f32 * 96.0,
                    TGT_Y + 96.0 + (slot / 4) as f32 * 44.0,
                );
                co_rows.push(RowSpec { from, to, delay: (p as f32) * 0.04 });
            }
        }

        let rep_state: Vec<(&RowSpec, f32)> = rep_rows
            .iter()
            .map(|r| (r, ((rep_travel - r.delay) / (1.0 - r.delay)).clamp(0.0, 1.0)))
            .collect();
        let co_state: Vec<(&RowSpec, f32)> = co_rows
            .iter()
            .map(|r| (r, ((co_travel - r.delay) / (1.0 - r.delay)).clamp(0.0, 1.0)))
            .collect();

        let rep_lines: Vec<_> = rep_state.iter().map(|(r, p)| {
            let opacity = (p * std::f32::consts::PI).sin() * 0.5 * rep_op;
            fframes::svgr!(<line x1={r.from.0} y1={r.from.1} x2={r.to.0} y2={r.to.1} stroke={ACCENT} stroke-width={2.0} opacity={opacity} />)
        }).collect();
        let rep_dots: Vec<_> = rep_state.iter().map(|(r, p)| {
            let x = r.from.0 + (r.to.0 - r.from.0) * p;
            let y = r.from.1 + (r.to.1 - r.from.1) * p;
            fframes::svgr!(<rect x={x} y={y} width={26.0} height={14.0} rx={7.0} fill={ACCENT} opacity={rep_op} />)
        }).collect();
        let co_lines: Vec<_> = co_state.iter().map(|(r, p)| {
            let opacity = (p * std::f32::consts::PI).sin() * 0.5 * co_op;
            fframes::svgr!(<line x1={r.from.0} y1={r.from.1} x2={r.to.0} y2={r.to.1} stroke={SUCCESS} stroke-width={2.0} opacity={opacity} />)
        }).collect();
        let co_dots: Vec<_> = co_state.iter().map(|(r, p)| {
            let x = r.from.0 + (r.to.0 - r.from.0) * p;
            let y = r.from.1 + (r.to.1 - r.from.1) * p;
            fframes::svgr!(<rect x={x} y={y} width={26.0} height={14.0} rx={7.0} fill={SUCCESS} opacity={co_op} />)
        }).collect();

        let src_boxes: Vec<_> = COUNTS.iter().enumerate().map(|(i, &count)| {
            let x = src_x(i);
            fframes::svgr!(
                <g opacity={src_in * src_out}>
                    <rect x={x} y={SRC_Y} width={SRC_W} height={SRC_H} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                    <text x={x + 24.0} y={SRC_Y + 50.0} font-family={FONT} font-size={34.0} font-weight={WEIGHT} fill={INK}>{format!("P{i}")}</text>
                    <text x={x + 24.0} y={SRC_Y + 78.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>{format!("{count} rows")}</text>
                </g>
            )
        }).collect();

        let rep_targets: Vec<_> = (0..3).map(|i| {
            let x = tgt_x(i);
            let rows = 16 / 3 + if i < 16 % 3 { 1 } else { 0 };
            fframes::svgr!(
                <g opacity={rep_op}>
                    <rect x={x} y={TGT_Y} width={TGT_W} height={TGT_H} rx={16.0} fill={PANEL} stroke={ACCENT} stroke-width={2.5} />
                    <text x={x + 32.0} y={TGT_Y + 52.0} font-family={FONT} font-size={32.0} font-weight={WEIGHT} fill={INK}>{format!("P{i} · after repartition")}</text>
                    <text x={x + 32.0} y={TGT_Y + 84.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>{format!("{rows} rows")}</text>
                </g>
            )
        }).collect();

        let co_targets: Vec<_> = (0..3).map(|i| {
            let x = tgt_x(i);
            let rows = match i {
                0 => 6,
                1 => 6,
                _ => 4,
            };
            fframes::svgr!(
                <g opacity={co_op}>
                    <rect x={x} y={TGT_Y} width={TGT_W} height={TGT_H} rx={16.0} fill={PANEL} stroke={SUCCESS} stroke-width={2.5} />
                    <text x={x + 32.0} y={TGT_Y + 52.0} font-family={FONT} font-size={32.0} font-weight={WEIGHT} fill={INK}>{format!("P{i} · after coalesce")}</text>
                    <text x={x + 32.0} y={TGT_Y + 84.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>{format!("{rows} rows")}</text>
                </g>
            )
        }).collect();

        let caption = caption_at(t);

        fframes::svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" viewBox={format!("0 0 {WIDTH} {HEIGHT}")} width={WIDTH} height={HEIGHT}>
                <rect width={WIDTH} height={HEIGHT} fill={BG} />
                <g opacity={fade_out}>
                    <text x={150.0 * UNIT} y={150.0 * UNIT} font-family={FONT} font-size={64.0 * UNIT} font-weight={WEIGHT} fill={INK} opacity={title_in}>
                        "Repartition vs coalesce"
                    </text>
                    <rect x={150.0 * UNIT} y={180.0 * UNIT} width={(120.0 * UNIT * title_in).max(0.5)} height={6.0 * UNIT} rx={3.0 * UNIT} fill={ACCENT} />

                    {src_boxes}

                    {rep_lines}
                    {rep_dots}
                    {rep_targets}

                    <g opacity={rep_op}>
                        <text x={960.0} y={572.0} font-family={FONT} font-size={50.0} font-weight={WEIGHT} fill={ACCENT} text-anchor="middle">"repartition(3)"</text>
                        <text x={960.0} y={614.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle">"full shuffle · every row crosses the network"</text>
                    </g>

                    {co_lines}
                    {co_dots}
                    {co_targets}

                    <g opacity={co_op}>
                        <text x={960.0} y={572.0} font-family={FONT} font-size={50.0} font-weight={WEIGHT} fill={SUCCESS} text-anchor="middle">"coalesce(3)"</text>
                        <text x={960.0} y={614.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle">"local merge · no shuffle, no network"</text>
                    </g>

                    <g opacity={summary_in}>
                        <rect x={150.0} y={390.0} width={760.0} height={300.0} rx={20.0} fill={PANEL} stroke={ACCENT} stroke-width={2.5} />
                        <rect x={150.0} y={390.0} width={8.0} height={300.0} rx={4.0} fill={ACCENT} />
                        <text x={190.0} y={464.0} font-family={FONT} font-size={46.0} font-weight={WEIGHT} fill={INK}>"repartition(n)"</text>
                        <text x={190.0} y={530.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={MUTED}>"Full shuffle of all rows"</text>
                        <text x={190.0} y={580.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={MUTED}>"Even, balanced partitions"</text>
                        <text x={190.0} y={630.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={MUTED}>"Network and disk cost"</text>

                        <rect x={1010.0} y={390.0} width={760.0} height={300.0} rx={20.0} fill={PANEL} stroke={SUCCESS} stroke-width={2.5} />
                        <rect x={1010.0} y={390.0} width={8.0} height={300.0} rx={4.0} fill={SUCCESS} />
                        <text x={1050.0} y={464.0} font-family={FONT} font-size={46.0} font-weight={WEIGHT} fill={INK}>"coalesce(n)"</text>
                        <text x={1050.0} y={530.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={MUTED}>"Merges partitions locally"</text>
                        <text x={1050.0} y={580.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={MUTED}>"No shuffle, much cheaper"</text>
                        <text x={1050.0} y={630.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={MUTED}>"Sizes can stay uneven"</text>
                    </g>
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
