//! Shuffle: rows with the same key regrouped across the network.
//! 46 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Transform, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct ShuffleMedia, "media");

pub const WIDTH: usize = 1920;
pub const HEIGHT: usize = 1080;

const FONT: &str = "DM Sans";
const WEIGHT: u16 = 500;
const BG: &str = "#fbfaf7";
const INK: &str = "#17191b";
const MUTED: &str = "#757b84";
const ACCENT: &str = "#d94f0b";
const PANEL: &str = "#ffffff";
const BORDER: &str = "#d2cdc1";
const SUCCESS: &str = "#0f766e";

const DURATION: f32 = 46.0;

/// Key letter, chip color and reduce-task name for the three keys.
const KEYS: [(&str, &str); 3] = [("A", ACCENT), ("B", SUCCESS), ("C", INK)];

pub struct ShuffleVideo<'a> {
    pub media: &'a ShuffleMedia,
    pub title: String,
}

impl<'a> ShuffleVideo<'a> {
    pub fn new(media: &'a ShuffleMedia, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for ShuffleVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("ShuffleVideo").field("title", &self.title).finish()
    }
}

/// Captions are timed in seconds; the active one is drawn at the bottom.
fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "A shuffle moves rows between tasks, grouped by key."),
        (6.0, "Each map task writes rows for every reduce partition."),
        (11.0, "Rows with the same key must land in the same reduce task."),
        (16.0, "Every row crosses the network: an all-to-all exchange."),
        (22.0, "The reduce side receives, sorts and merges its rows."),
        (27.0, "Shuffle cost: network transfer, disk spill, serialization."),
        (33.0, "Pre-aggregate and tune partitions to keep the shuffle small."),
        (39.0, "Wide transformations like groupBy and join pay this cost."),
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

struct Chip {
    key: usize,
    map: usize,
}

impl Video for ShuffleVideo<'_> {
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
        let boxes_in = frame.animate(&fframes::timeline!(at 0.6 => 2.0, animate 0.0_f32 => 1.0, ease));
        let network_in = frame.animate(&fframes::timeline!(at 4.2 => 5.2, animate 0.0_f32 => 1.0, ease));
        let travel = frame.animate(&fframes::timeline!(at 8.0 => 19.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let hash_in = frame.animate(&fframes::timeline!(at 19.2 => 20.2, animate 0.0_f32 => 1.0, ease));
        let panel_in = frame.animate(&fframes::timeline!(at 30.8 => 32.0, animate 0.0_f32 => 1.0, spring));
        let fade_out = frame.animate(&fframes::timeline!(at 44.6 => 45.6, animate 1.0_f32 => 0.0, Easing::EaseIn));

        // Map and reduce task panels, three each, aligned in two columns.
        let maps: Vec<(f32, f32, f32, f32)> = (0..3)
            .map(|i| (150.0, 300.0 + i as f32 * 200.0, 360.0, 180.0))
            .collect();
        let reduces: Vec<(f32, f32, f32, f32)> = (0..3)
            .map(|k| (1380.0, 300.0 + k as f32 * 200.0, 390.0, 180.0))
            .collect();

        // One row per (key, map task). Ordered key-major so key A travels first.
        let mut chips: Vec<Chip> = Vec::new();
        for (key, _) in KEYS.iter().enumerate() {
            for map in 0..3 {
                chips.push(Chip { key, map });
            }
        }

        // Travel position: start in the map panel, end in the reduce panel that owns the key.
        let chip_svg: Vec<_> = chips
            .iter()
            .enumerate()
            .map(|(index, chip)| {
                let (mx, my, _, _) = maps[chip.map];
                let (rx, ry, _, _) = reduces[chip.key];
                let sx = mx + 24.0;
                let sy = my + 70.0 + chip.key as f32 * 38.0;
                let ex = rx + 120.0;
                let ey = ry + 70.0 + chip.map as f32 * 38.0;
                let q = smooth(((travel - index as f32 * 0.08) / 0.35).clamp(0.0, 1.0));
                let arc = (chip.key as f32 - 1.0) * 30.0 + (chip.map as f32 - 1.0) * 12.0;
                let x = lerp(sx, ex, q);
                let y = lerp(sy, ey, q) + arc * (std::f32::consts::PI * q).sin();
                let appear = smooth(phase(t, 2.4 + index as f32 * 0.07, 2.9 + index as f32 * 0.07));
                fframes::svgr!(
                    <g opacity={appear}>
                        <rect x={x} y={y} width={150.0} height={28.0} rx={14.0} fill={KEYS[chip.key].1} />
                        <text x={x + 14.0} y={y + 20.0} font-family={FONT} font-size={20.0} font-weight={WEIGHT} fill="#ffffff">{format!("{} · {}", KEYS[chip.key].0, chip.map + 1)}</text>
                    </g>
                )
            })
            .collect();

        let map_svg: Vec<_> = maps
            .iter()
            .enumerate()
            .map(|(i, b)| {
                let appear = smooth(phase(t, 0.6 + i as f32 * 0.12, 1.4 + i as f32 * 0.12)) * boxes_in;
                fframes::svgr!(
                    <g opacity={appear} transform={Transform::translate(0.0, (1.0 - appear) * 30.0)}>
                        <rect x={b.0} y={b.1} width={b.2} height={b.3} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <rect x={b.0} y={b.1} width={8.0} height={b.3} rx={4.0} fill={ACCENT} />
                        <text x={b.0 + 32.0} y={b.1 + 48.0} font-family={FONT} font-size={36.0} font-weight={WEIGHT} fill={INK}>{format!("Map task {}", i + 1)}</text>
                        <text x={b.0 + 32.0} y={b.1 + 82.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED}>"reads one partition"</text>
                    </g>
                )
            })
            .collect();

        let reduce_svg: Vec<_> = reduces
            .iter()
            .enumerate()
            .map(|(k, b)| {
                let appear = smooth(phase(t, 0.9 + k as f32 * 0.12, 1.7 + k as f32 * 0.12)) * boxes_in;
                fframes::svgr!(
                    <g opacity={appear} transform={Transform::translate(0.0, (1.0 - appear) * 30.0)}>
                        <rect x={b.0} y={b.1} width={b.2} height={b.3} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <rect x={b.0 + b.2 - 8.0} y={b.1} width={8.0} height={b.3} rx={4.0} fill={KEYS[k].1} />
                        <circle cx={b.0 + 32.0} cy={b.1 + 36.0} r={10.0} fill={KEYS[k].1} />
                        <text x={b.0 + 54.0} y={b.1 + 48.0} font-family={FONT} font-size={36.0} font-weight={WEIGHT} fill={INK}>{format!("Reduce task {}", k)}</text>
                        <text x={b.0 + 32.0} y={b.1 + 82.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED}>{format!("owns key {}", KEYS[k].0)}</text>
                    </g>
                )
            })
            .collect();

        let connector_svg: Vec<_> = (0..3)
            .flat_map(|m| (0..3).map(move |k| (m, k)))
            .map(|(m, k)| {
                let (mx, my, _, _) = maps[m];
                let (rx, ry, _, _) = reduces[k];
                fframes::svgr!(
                    <line x1={mx + 360.0} y1={my + 90.0} x2={rx} y2={ry + 90.0} stroke={BORDER} stroke-width={2.0} stroke-dasharray="8 10" opacity={network_in * 0.55} />
                )
            })
            .collect();

        // Hash banner: why every row of a key ends up in the same task.
        let hash_svg = fframes::svgr!(
            <g opacity={hash_in}>
                <rect x={700.0} y={216.0} width={520.0} height={54.0} rx={27.0} fill="#ffffff" stroke={BORDER} stroke-width={2.0} />
                <text x={960.0} y={252.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"hash(key) % 3 = reduce task"</text>
            </g>
        );

        // Cost panel, shown while the diagram dims.
        let cost_lines: [(&str, &str); 3] = [
            ("Network", "every row crosses the network"),
            ("Disk", "map output spills, reduce reads"),
            ("CPU", "serialize, sort, merge"),
        ];
        let cost_svg: Vec<_> = cost_lines
            .iter()
            .enumerate()
            .map(|(i, (label, text))| {
                let appear = smooth(phase(t, 32.2 + i as f32 * 0.8, 32.8 + i as f32 * 0.8));
                fframes::svgr!(
                    <g opacity={appear} transform={Transform::translate((1.0 - appear) * 24.0, 0.0)}>
                        <rect x={610.0} y={460.0 + i as f32 * 60.0 - 24.0} width={8.0} height={34.0} rx={4.0} fill={ACCENT} />
                        <text x={634.0} y={460.0 + i as f32 * 60.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={ACCENT}>{*label}</text>
                        <text x={790.0} y={460.0 + i as f32 * 60.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK}>{*text}</text>
                    </g>
                )
            })
            .collect();

        let panel_svg = fframes::svgr!(
            <g opacity={panel_in}>
                <rect x={560.0} y={330.0} width={800.0} height={300.0} rx={20.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                <rect x={560.0} y={330.0} width={800.0} height={8.0} rx={4.0} fill={ACCENT} />
                <text x={610.0} y={404.0} font-family={FONT} font-size={42.0} font-weight={WEIGHT} fill={INK}>"Shuffle is expensive"</text>
                {cost_svg}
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

                    <g opacity={1.0 - 0.7 * panel_in}>
                        {connector_svg}
                        {map_svg}
                        {reduce_svg}
                        {chip_svg}
                        {hash_svg}
                    </g>
                    {panel_svg}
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
