//! Broadcast join: the small table is copied to every executor, the big table is not shuffled.
//! 44 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Transform, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct BroadcastJoinMedia, "media");

pub const WIDTH: usize = 1920;
pub const HEIGHT: usize = 1080;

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

const DURATION: f32 = 44.0;

const PARTS: [(&str, [&str; 3]); 3] = [
    ("partition 1", ["o1 · c1", "o2 · c2", "o3 · c1"]),
    ("partition 2", ["o4 · c3", "o5 · c2", "o6 · c1"]),
    ("partition 3", ["o7 · c3", "o8 · c1", "o9 · c2"]),
];

const SMALL: [(&str, &str); 3] = [("c1", "Ada"), ("c2", "Bo"), ("c3", "Cy")];

const JOINED: [[&str; 3]; 3] = [
    ["o1 · Ada", "o2 · Bo", "o3 · Ada"],
    ["o4 · Cy", "o5 · Bo", "o6 · Ada"],
    ["o7 · Cy", "o8 · Ada", "o9 · Bo"],
];

pub struct BroadcastJoinVideo<'a> {
    pub media: &'a BroadcastJoinMedia,
    pub title: String,
}

impl<'a> BroadcastJoinVideo<'a> {
    pub fn new(media: &'a BroadcastJoinMedia, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for BroadcastJoinVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("BroadcastJoinVideo").field("title", &self.title).finish()
    }
}

/// Captions are timed in seconds; the active one is drawn at the bottom.
fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "A broadcast join avoids shuffling the big table."),
        (5.0, "The big table is already split into partitions."),
        (10.0, "The small table is copied to every executor."),
        (17.0, "Each executor joins its partition locally."),
        (24.0, "No rows move between executors: no shuffle."),
        (31.0, "Broadcasting trades a tiny copy for a big shuffle."),
        (38.0, "Use it when the small side fits in executor memory."),
    ];
    let mut current = captions[0].1;
    for (start, text) in captions {
        if seconds >= *start {
            current = text;
        }
    }
    current
}

fn phase(t: f32, start: f32, end: f32) -> f32 {
    ((t - start) / (end - start)).clamp(0.0, 1.0)
}

fn smooth(x: f32) -> f32 {
    let x = x.clamp(0.0, 1.0);
    x * x * (3.0 - 2.0 * x)
}

fn lerp(a: f32, b: f32, t: f32) -> f32 {
    a + (b - a) * t
}

impl Video for BroadcastJoinVideo<'_> {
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
        let tables_in = frame.animate(&fframes::timeline!(at 0.6 => 1.8, animate 0.0_f32 => 1.0, spring));
        let split_in = frame.animate(&fframes::timeline!(at 5.8 => 6.8, animate 0.0_f32 => 1.0, ease));
        let broadcast = frame.animate(&fframes::timeline!(at 10.5 => 16.5, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let call_in = frame.animate(&fframes::timeline!(at 9.2 => 10.2, animate 0.0_f32 => 1.0, ease));
        let no_shuffle = frame.animate(&fframes::timeline!(at 24.5 => 25.5, animate 0.0_f32 => 1.0, spring));
        let panel_in = frame.animate(&fframes::timeline!(at 30.8 => 32.0, animate 0.0_f32 => 1.0, spring));
        let fade_out = frame.animate(&fframes::timeline!(at 42.8 => 43.8, animate 1.0_f32 => 0.0, Easing::EaseIn));

        let big = (150.0_f32, 300.0_f32, 400.0_f32, 560.0_f32);
        let small = (640.0_f32, 300.0_f32, 380.0_f32, 240.0_f32);
        let execs: Vec<(f32, f32)> = (0..3).map(|i| (1180.0, 240.0 + i as f32 * 230.0)).collect();

        // Big table partition groups.
        let big_svg: Vec<_> = PARTS
            .iter()
            .enumerate()
            .map(|(p, (label, rows))| {
                let y = 385.0 + p as f32 * 155.0;
                let chips: Vec<_> = rows
                    .iter()
                    .enumerate()
                    .map(|(i, row)| {
                        fframes::svgr!(
                            <g>
                                <rect x={191.0 + i as f32 * 108.0} y={y + 50.0} width={100.0} height={26.0} rx={13.0} fill={ACCENT_SOFT} stroke={ACCENT} stroke-width={1.5} />
                                <text x={241.0 + i as f32 * 108.0} y={y + 68.0} font-family={FONT} font-size={17.0} font-weight={WEIGHT} fill={ACCENT} text-anchor="middle">{*row}</text>
                            </g>
                        )
                    })
                    .collect();
                fframes::svgr!(
                    <g opacity={split_in}>
                        <rect x={175.0} y={y} width={350.0} height={135.0} rx={12.0} fill="#ffffff" stroke={BORDER} stroke-width={1.5} />
                        <text x={191.0} y={y + 30.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>{*label}</text>
                        {chips}
                    </g>
                )
            })
            .collect();

        // Executor boxes with their local partition tag, broadcast copy tag and join result.
        let exec_svg: Vec<_> = execs
            .iter()
            .enumerate()
            .map(|(i, (x, y))| {
                let (x, y) = (*x, *y);
                let appear = smooth(phase(t, 4.5 + i as f32 * 0.2, 5.3 + i as f32 * 0.2));
                let copy_tag = smooth(phase(t, 16.2 + i as f32 * 0.25, 16.8 + i as f32 * 0.25));
                let chips: Vec<_> = JOINED[i]
                    .iter()
                    .enumerate()
                    .map(|(j, joined)| {
                        let a = smooth(phase(t, 18.5 + i as f32 * 0.3 + j as f32 * 0.14, 19.0 + i as f32 * 0.3 + j as f32 * 0.14));
                        fframes::svgr!(
                            <g opacity={a} transform={Transform::translate(0.0, (1.0 - a) * 12.0)}>
                                <rect x={x + 24.0 + j as f32 * 170.0} y={y + 126.0} width={160.0} height={34.0} rx={17.0} fill={ACCENT} />
                                <text x={x + 104.0 + j as f32 * 170.0} y={y + 149.0} font-family={FONT} font-size={18.0} font-weight={WEIGHT} fill="#ffffff" text-anchor="middle">{*joined}</text>
                            </g>
                        )
                    })
                    .collect();
                fframes::svgr!(
                    <g opacity={appear} transform={Transform::translate((1.0 - appear) * 30.0, 0.0)}>
                        <rect x={x} y={y} width={590.0} height={200.0} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <rect x={x} y={y} width={8.0} height={200.0} rx={4.0} fill={ACCENT} />
                        <text x={x + 24.0} y={y + 42.0} font-family={FONT} font-size={32.0} font-weight={WEIGHT} fill={INK}>{format!("Executor {}", i + 1)}</text>
                        <rect x={x + 24.0} y={y + 58.0} width={132.0} height={28.0} rx={14.0} fill={ACCENT_SOFT} stroke={ACCENT} stroke-width={1.5} />
                        <text x={x + 90.0} y={y + 77.0} font-family={FONT} font-size={17.0} font-weight={WEIGHT} fill={ACCENT} text-anchor="middle">{format!("partition {}", i + 1)}</text>
                        <g opacity={copy_tag}>
                            <rect x={x + 166.0} y={y + 58.0} width={156.0} height={28.0} rx={14.0} fill="#e6f4f1" stroke={SUCCESS} stroke-width={1.5} />
                            <text x={x + 244.0} y={y + 77.0} font-family={FONT} font-size={17.0} font-weight={WEIGHT} fill={SUCCESS} text-anchor="middle">"customers copy"</text>
                        </g>
                        <text x={x + 24.0} y={y + 116.0} font-family={FONT} font-size={18.0} font-weight={WEIGHT} fill={MUTED} opacity={copy_tag}>"joined locally"</text>
                        {chips}
                    </g>
                )
            })
            .collect();

        // The small table, copied to each executor.
        let small_rows: Vec<_> = SMALL
            .iter()
            .enumerate()
            .map(|(i, (key, name))| {
                fframes::svgr!(
                    <g>
                        <rect x={664.0} y={372.0 + i as f32 * 44.0} width={332.0} height={34.0} rx={10.0} fill="#e6f4f1" />
                        <text x={680.0} y={372.0 + i as f32 * 44.0 + 24.0} font-family={FONT} font-size={20.0} font-weight={WEIGHT} fill={SUCCESS}>{format!("{key} · {name}")}</text>
                    </g>
                )
            })
            .collect();

        let copy_svg: Vec<_> = execs
            .iter()
            .enumerate()
            .map(|(i, (x, y))| {
                let p = smooth(((broadcast - i as f32 * 0.12) / 0.65).clamp(0.0, 1.0));
                let sx = 1020.0;
                let sy = 430.0;
                let ex = x + 175.0;
                let ey = y + 60.0;
                let cx = lerp(sx, ex, p);
                let cy = lerp(sy, ey, p) - (i as f32 - 1.0) * 40.0 * (std::f32::consts::PI * p).sin();
                let opacity = if p > 0.001 && p < 0.999 { tables_in } else { 0.0 };
                fframes::svgr!(
                    <g opacity={opacity}>
                        <rect x={cx} y={cy} width={110.0} height={30.0} rx={15.0} fill={SUCCESS} />
                        <text x={cx + 55.0} y={cy + 20.0} font-family={FONT} font-size={17.0} font-weight={WEIGHT} fill="#ffffff" text-anchor="middle">"20 MB"</text>
                    </g>
                )
            })
            .collect();

        let call_svg = fframes::svgr!(
            <g opacity={call_in}>
                <rect x={640.0} y={570.0} width={380.0} height={46.0} rx={23.0} fill="#ffffff" stroke={BORDER} stroke-width={2.0} />
                <text x={830.0} y={600.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"broadcast(customers)"</text>
            </g>
        );

        let no_shuffle_svg = fframes::svgr!(
            <g opacity={no_shuffle}>
                <rect x={640.0} y={638.0} width={380.0} height={46.0} rx={23.0} fill="#e6f4f1" stroke={SUCCESS} stroke-width={2.0} />
                <text x={830.0} y={668.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={SUCCESS} text-anchor="middle">"0 rows between executors"</text>
            </g>
        );

        // Broadcast vs shuffle comparison.
        let compare_svg = fframes::svgr!(
            <g opacity={panel_in}>
                <rect x={560.0} y={330.0} width={800.0} height={300.0} rx={20.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                <rect x={560.0} y={330.0} width={800.0} height={8.0} rx={4.0} fill={ACCENT} />
                <text x={610.0} y={404.0} font-family={FONT} font-size={42.0} font-weight={WEIGHT} fill={INK}>"Broadcast vs shuffle join"</text>

                <text x={610.0} y={462.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={ACCENT}>"Broadcast"</text>
                <text x={790.0} y={462.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={INK}>"copy the small table"</text>
                <rect x={610.0} y={478.0} width={140.0} height={10.0} rx={5.0} fill={ACCENT} />
                <text x={766.0} y={488.0} font-family={FONT} font-size={18.0} font-weight={WEIGHT} fill={MUTED}>"20 MB × executors"</text>

                <text x={610.0} y={542.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={MUTED}>"Shuffle"</text>
                <text x={790.0} y={542.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={INK}>"exchange both tables"</text>
                <rect x={610.0} y={558.0} width={560.0} height={10.0} rx={5.0} fill={MUTED} />
                <text x={1186.0} y={568.0} font-family={FONT} font-size={18.0} font-weight={WEIGHT} fill={MUTED}>"2 TB across the network"</text>
            </g>
        );

        let caption = caption_at(t);

        fframes::svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" viewBox={format!("0 0 {WIDTH} {HEIGHT}")} width={WIDTH} height={HEIGHT}>
                <rect width={WIDTH} height={HEIGHT} fill={BG} />
                <g opacity={fade_out}>
                    <text x={150.0} y={150.0} font-family={FONT} font-size={64.0} font-weight={WEIGHT} fill={INK} opacity={title_in}>
                        {self.title.as_str()}
                    </text>
                    <rect x={150.0} y={180.0} width={(120.0 * title_in).max(0.5)} height={6.0} rx={3.0} fill={ACCENT} />

                    <g opacity={1.0 - 0.75 * panel_in}>
                        <g opacity={tables_in}>
                            <rect x={big.0} y={big.1} width={big.2} height={big.3} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                            <text x={180.0} y={352.0} font-family={FONT} font-size={34.0} font-weight={WEIGHT} fill={INK}>"orders"</text>
                            <text x={180.0} y={380.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>"big table · 2 TB"</text>

                            <rect x={small.0} y={small.1} width={small.2} height={small.3} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                            <text x={664.0} y={342.0} font-family={FONT} font-size={34.0} font-weight={WEIGHT} fill={INK}>"customers"</text>
                            <text x={664.0} y={368.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>"small table · 20 MB"</text>
                            {small_rows}
                        </g>
                        {big_svg}
                        {exec_svg}
                        {copy_svg}
                        {call_svg}
                        {no_shuffle_svg}
                    </g>
                    {compare_svg}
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
