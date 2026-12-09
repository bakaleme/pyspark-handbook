//! Window functions: partition, order, then compute per partition without collapsing rows.
//! 46 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct WindowFunctionsMedia, "media");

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

pub struct WindowFunctionsVideo<'a> {
    pub media: &'a WindowFunctionsMedia,
    pub title: String,
}

impl<'a> WindowFunctionsVideo<'a> {
    pub fn new(media: &'a WindowFunctionsMedia, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for WindowFunctionsVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("WindowFunctionsVideo").field("title", &self.title).finish()
    }
}

/// Captions are timed in seconds; the active one is drawn at the bottom.
fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "Window functions compute over a group of rows."),
        (3.5, "PARTITION BY splits the rows into independent groups."),
        (9.5, "ORDER BY sorts the rows inside each partition."),
        (15.5, "row_number() numbers rows in each partition."),
        (22.5, "rank() shares a number on ties, then skips."),
        (29.5, "lag() reads the previous row's value."),
        (36.5, "No rows collapse: every input row stays."),
        (42.5, "The window sees many rows; the output keeps them all."),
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

struct Emp {
    name: &'static str,
    dept: usize,
    salary: i32,
}

/// Source order is deliberately unsorted: Cy, Ada, Di, Bo, Finn, Eve.
const EMPS: [Emp; 6] = [
    Emp { name: "Cy", dept: 0, salary: 70 },
    Emp { name: "Ada", dept: 0, salary: 90 },
    Emp { name: "Di", dept: 0, salary: 55 },
    Emp { name: "Bo", dept: 0, salary: 90 },
    Emp { name: "Finn", dept: 1, salary: 60 },
    Emp { name: "Eve", dept: 1, salary: 85 },
];

const ROW_W: f32 = 640.0;
const ROW_H: f32 = 64.0;
const ROW_GAP: f32 = 78.0;
const ROW_TOP: f32 = 430.0;

impl Video for WindowFunctionsVideo<'_> {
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
        let rows_in = frame.animate(&fframes::timeline!(at 0.5 => 1.7, animate 0.0_f32 => 1.0, spring));
        let formula_in = frame.animate(&fframes::timeline!(at 3.2 => 4.2, animate 0.0_f32 => 1.0, ease));
        let partition = frame.animate(&fframes::timeline!(at 3.5 => 6.5, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let order = frame.animate(&fframes::timeline!(at 9.8 => 12.2, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let rn_in = frame.animate(&fframes::timeline!(at 15.8 => 16.8, animate 0.0_f32 => 1.0, ease));
        let rank_in = frame.animate(&fframes::timeline!(at 22.8 => 23.8, animate 0.0_f32 => 1.0, ease));
        let lag_in = frame.animate(&fframes::timeline!(at 29.8 => 30.8, animate 0.0_f32 => 1.0, ease));
        let count_in = frame.animate(&fframes::timeline!(at 36.5 => 37.5, animate 0.0_f32 => 1.0, spring));
        let fade_out = frame.animate(&fframes::timeline!(at 45.0 => 45.8, animate 1.0_f32 => 0.0, Easing::EaseIn));

        // Sorted order per partition, salary desc then name, used for slots, rank and lag.
        let mut sorted: Vec<Vec<usize>> = vec![Vec::new(), Vec::new()];
        for (i, e) in EMPS.iter().enumerate() {
            sorted[e.dept].push(i);
        }
        for list in sorted.iter_mut() {
            list.sort_by(|a, b| {
                EMPS[*b].salary.cmp(&EMPS[*a].salary).then(EMPS[*a].name.cmp(EMPS[*b].name))
            });
        }

        let panels: [(f32, f32, f32, f32); 2] = [(170.0, 340.0, 700.0, 420.0), (1050.0, 340.0, 700.0, 420.0)];

        let row_svg: Vec<_> = EMPS
            .iter()
            .enumerate()
            .map(|(i, e)| {
                let panel_x = panels[e.dept].0;
                let insert_slot = EMPS[..i].iter().filter(|o| o.dept == e.dept).count();
                let sorted_slot = sorted[e.dept].iter().position(|x| *x == i).unwrap();
                let x = lerp(640.0, panel_x + 30.0, partition);
                let y0 = 330.0 + i as f32 * ROW_GAP;
                let y_insert = ROW_TOP + insert_slot as f32 * ROW_GAP;
                let y_sorted = ROW_TOP + sorted_slot as f32 * ROW_GAP;
                let y = lerp(lerp(y0, y_insert, partition), y_sorted, order);
                let appear = smooth(phase(t, 0.5 + i as f32 * 0.1, 1.2 + i as f32 * 0.1)) * rows_in;

                let rn = (sorted_slot + 1) as f32;
                let rank = 1 + sorted[e.dept].iter().filter(|o| EMPS[**o].salary > e.salary).count();
                let lag = if sorted_slot == 0 {
                    None
                } else {
                    Some(EMPS[sorted[e.dept][sorted_slot - 1]].salary)
                };

                let rn_row = smooth(phase(t, 15.8 + sorted_slot as f32 * 0.1, 16.3 + sorted_slot as f32 * 0.1));
                let rank_row = smooth(phase(t, 22.8 + sorted_slot as f32 * 0.1, 23.3 + sorted_slot as f32 * 0.1));
                let lag_row = smooth(phase(t, 30.0 + sorted_slot as f32 * 0.7, 30.5 + sorted_slot as f32 * 0.7));
                let connector = if lag.is_some() {
                    lag_row * (1.0 - smooth(phase(t, 31.2 + sorted_slot as f32 * 0.7, 31.6 + sorted_slot as f32 * 0.7)))
                } else {
                    0.0
                };

                let lag_x = x + 550.0;
                let prev_y = ROW_TOP + (sorted_slot as f32 - 1.0) * ROW_GAP;
                let connector_points = format!(
                    "{},{} {},{} {},{}",
                    lag_x + 52.0,
                    prev_y + 32.0,
                    lag_x + 52.0,
                    y + 10.0,
                    lag_x + 32.0,
                    y + 32.0
                );

                fframes::svgr!(
                    <g opacity={appear}>
                        <rect x={x} y={y} width={ROW_W} height={ROW_H} rx={12.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <rect x={x} y={y} width={ROW_W} height={ROW_H} rx={12.0} fill="none" stroke={ACCENT} stroke-width={2.5} opacity={connector} />
                        <text x={x + 24.0} y={y + 40.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={INK}>{e.name}</text>
                        <text x={x + 220.0} y={y + 40.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={INK}>{format!("{}", e.salary)}</text>
                        <text x={x + 350.0} y={y + 40.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={ACCENT} opacity={rn_row}>{format!("{}", rn as i32)}</text>
                        <text x={x + 450.0} y={y + 40.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={SUCCESS} opacity={rank_row}>{format!("{rank}")}</text>
                        <text x={x + 550.0} y={y + 40.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={MUTED} opacity={lag_row}>{match lag { Some(v) => format!("{v}"), None => "–".to_string() }}</text>
                        <polyline points={connector_points} fill="none" stroke={ACCENT} stroke-width={2.0} opacity={connector} />
                        <circle cx={lag_x + 32.0} cy={y + 32.0} r={4.0} fill={ACCENT} opacity={connector} />
                    </g>
                )
            })
            .collect();

        let panel_svg: Vec<_> = panels
            .iter()
            .enumerate()
            .map(|(d, p)| {
                let dot = if d == 0 { ACCENT } else { SUCCESS };
                fframes::svgr!(
                    <g opacity={partition}>
                        <rect x={p.0} y={p.1} width={p.2} height={p.3} rx={16.0} fill="#ffffff" stroke={BORDER} stroke-width={2.0} />
                        <circle cx={p.0 + 34.0} cy={p.1 + 42.0} r={9.0} fill={dot} />
                        <text x={p.0 + 54.0} y={p.1 + 52.0} font-family={FONT} font-size={32.0} font-weight={WEIGHT} fill={INK}>{format!("dept {}", if d == 0 { "A" } else { "B" })}</text>
                        <text x={p.0 + p.2 - 30.0} y={p.1 + 52.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED} text-anchor="end">{format!("{} rows", if d == 0 { 4 } else { 2 })}</text>
                    </g>
                )
            })
            .collect();

        let header_svg: Vec<_> = panels
            .iter()
            .map(|p| {
                fframes::svgr!(
                    <g opacity={partition}>
                        <text x={p.0 + 54.0} y={p.1 + 84.0} font-family={FONT} font-size={18.0} font-weight={WEIGHT} fill={MUTED}>"name"</text>
                        <text x={p.0 + 250.0} y={p.1 + 84.0} font-family={FONT} font-size={18.0} font-weight={WEIGHT} fill={MUTED}>"salary"</text>
                        <text x={p.0 + 380.0} y={p.1 + 84.0} font-family={FONT} font-size={18.0} font-weight={WEIGHT} fill={ACCENT} opacity={rn_in}>"row_number"</text>
                        <text x={p.0 + 480.0} y={p.1 + 84.0} font-family={FONT} font-size={18.0} font-weight={WEIGHT} fill={SUCCESS} opacity={rank_in}>"rank"</text>
                        <text x={p.0 + 580.0} y={p.1 + 84.0} font-family={FONT} font-size={18.0} font-weight={WEIGHT} fill={MUTED} opacity={lag_in}>"lag"</text>
                    </g>
                )
            })
            .collect();

        let count_svg = fframes::svgr!(
            <g opacity={count_in}>
                <rect x={1330.0} y={116.0} width={440.0} height={64.0} rx={32.0} fill="#ffffff" stroke={BORDER} stroke-width={2.0} />
                <text x={1550.0} y={158.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"6 rows in · 6 rows out"</text>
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
                    <text x={150.0} y={232.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={MUTED} opacity={formula_in}>
                        "over (partition by dept order by salary desc)"
                    </text>
                    {count_svg}
                    {panel_svg}
                    {header_svg}
                    {row_svg}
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
