//! Joins: inner, left, right and full joins combining two row sets.
//! 46 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Transform, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct JoinsMedia, "media");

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

const DURATION: f32 = 46.0;

pub struct JoinsVideo<'a> {
    pub media: &'a JoinsMedia,
    pub title: String,
}

impl<'a> JoinsVideo<'a> {
    pub fn new(media: &'a JoinsMedia, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for JoinsVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("JoinsVideo").field("title", &self.title).finish()
    }
}

/// Captions are timed in seconds; the active one is drawn at the bottom.
fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "A join combines rows from two tables on a key."),
        (5.0, "Inner join: keep only rows that match on both sides."),
        (15.0, "Left join: keep every left row, NULL when unmatched."),
        (25.0, "Right join: keep every right row, NULL when unmatched."),
        (35.0, "Full join: keep everything, matching where possible."),
        (44.0, "The join type decides which unmatched rows survive."),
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

struct ResultRow {
    key: &'static str,
    left: &'static str,
    right: &'static str,
    matched: bool,
}

struct Phase {
    label: &'static str,
    sub: &'static str,
    start: f32,
    end: f32,
    /// (kept, matched) per left row: keys 1, 2, 3, 4.
    left: [(bool, bool); 4],
    /// (kept, matched) per right row: keys 2, 3, 5.
    right: [(bool, bool); 3],
    rows: &'static [ResultRow],
}

const PHASES: [Phase; 4] = [
    Phase {
        label: "INNER JOIN",
        sub: "only matched keys",
        start: 4.5,
        end: 14.5,
        left: [(false, false), (true, true), (true, true), (false, false)],
        right: [(true, true), (true, true), (false, false)],
        rows: &[
            ResultRow { key: "2", left: "Bo", right: "Engineering", matched: true },
            ResultRow { key: "3", left: "Cy", right: "Design", matched: true },
        ],
    },
    Phase {
        label: "LEFT JOIN",
        sub: "every left row survives",
        start: 14.8,
        end: 24.8,
        left: [(true, false), (true, true), (true, true), (true, false)],
        right: [(true, true), (true, true), (false, false)],
        rows: &[
            ResultRow { key: "1", left: "Ada", right: "NULL", matched: false },
            ResultRow { key: "2", left: "Bo", right: "Engineering", matched: true },
            ResultRow { key: "3", left: "Cy", right: "Design", matched: true },
            ResultRow { key: "4", left: "Di", right: "NULL", matched: false },
        ],
    },
    Phase {
        label: "RIGHT JOIN",
        sub: "every right row survives",
        start: 25.1,
        end: 35.1,
        left: [(false, false), (true, true), (true, true), (false, false)],
        right: [(true, true), (true, true), (true, false)],
        rows: &[
            ResultRow { key: "2", left: "Bo", right: "Engineering", matched: true },
            ResultRow { key: "3", left: "Cy", right: "Design", matched: true },
            ResultRow { key: "5", left: "NULL", right: "Sales", matched: false },
        ],
    },
    Phase {
        label: "FULL JOIN",
        sub: "everything survives",
        start: 35.4,
        end: 45.0,
        left: [(true, false), (true, true), (true, true), (true, false)],
        right: [(true, true), (true, true), (true, false)],
        rows: &[
            ResultRow { key: "1", left: "Ada", right: "NULL", matched: false },
            ResultRow { key: "2", left: "Bo", right: "Engineering", matched: true },
            ResultRow { key: "3", left: "Cy", right: "Design", matched: true },
            ResultRow { key: "4", left: "Di", right: "NULL", matched: false },
            ResultRow { key: "5", left: "NULL", right: "Sales", matched: false },
        ],
    },
];

const LEFT_NAMES: [&str; 4] = ["Ada", "Bo", "Cy", "Di"];
const RIGHT_NAMES: [&str; 3] = ["Engineering", "Design", "Sales"];

fn phase_active(t: f32, p: &Phase) -> f32 {
    smooth(phase(t, p.start, p.start + 0.5)) * (1.0 - smooth(phase(t, p.end - 0.5, p.end)))
}

impl Video for JoinsVideo<'_> {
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
        let result_in = frame.animate(&fframes::timeline!(at 3.2 => 4.2, animate 0.0_f32 => 1.0, ease));
        let fade_out = frame.animate(&fframes::timeline!(at 45.0 => 45.8, animate 1.0_f32 => 0.0, Easing::EaseIn));

        let left_panel = (150.0_f32, 310.0_f32, 430.0_f32, 410.0_f32);
        let right_panel = (1340.0_f32, 310.0_f32, 430.0_f32, 410.0_f32);
        let result_panel = (650.0_f32, 310.0_f32, 620.0_f32, 560.0_f32);

        // Row chrome shared by both source tables.
        let left_rows: Vec<_> = (0..4)
            .map(|i| {
                let y = 406.0 + i as f32 * 74.0;
                let mut solid = 0.0_f32;
                let mut dashed = 0.0_f32;
                let mut dim = 1.0_f32;
                for p in PHASES.iter() {
                    let a = phase_active(t, p);
                    if a <= 0.001 {
                        continue;
                    }
                    let (kept, matched) = p.left[i];
                    if kept {
                        if matched {
                            solid = a;
                        } else {
                            dashed = a;
                        }
                    } else {
                        dim = dim.min(1.0 - 0.65 * a);
                    }
                }
                let key = i + 1;
                let badge_fill = if solid > 0.5 { ACCENT } else { BORDER };
                let badge_text = if solid > 0.5 { "#ffffff" } else { INK };
                fframes::svgr!(
                    <g opacity={dim}>
                        <rect x={180.0} y={y} width={370.0} height={60.0} rx={12.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <rect x={180.0} y={y} width={370.0} height={60.0} rx={12.0} fill="none" stroke={ACCENT} stroke-width={3.0} opacity={solid} />
                        <rect x={180.0} y={y} width={370.0} height={60.0} rx={12.0} fill="none" stroke={MUTED} stroke-width={2.0} stroke-dasharray="8 8" opacity={dashed} />
                        <rect x={196.0} y={y + 12.0} width={44.0} height={36.0} rx={10.0} fill={badge_fill} />
                        <text x={218.0} y={y + 38.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={badge_text} text-anchor="middle">{format!("{key}")}</text>
                        <text x={258.0} y={y + 40.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK}>{LEFT_NAMES[i]}</text>
                    </g>
                )
            })
            .collect();

        let right_rows: Vec<_> = (0..3)
            .map(|i| {
                let y = 406.0 + i as f32 * 74.0;
                let mut solid = 0.0_f32;
                let mut dashed = 0.0_f32;
                let mut dim = 1.0_f32;
                for p in PHASES.iter() {
                    let a = phase_active(t, p);
                    if a <= 0.001 {
                        continue;
                    }
                    let (kept, matched) = p.right[i];
                    if kept {
                        if matched {
                            solid = a;
                        } else {
                            dashed = a;
                        }
                    } else {
                        dim = dim.min(1.0 - 0.65 * a);
                    }
                }
                let key = [2, 3, 5][i];
                let badge_fill = if solid > 0.5 { ACCENT } else { BORDER };
                let badge_text = if solid > 0.5 { "#ffffff" } else { INK };
                fframes::svgr!(
                    <g opacity={dim}>
                        <rect x={1370.0} y={y} width={370.0} height={60.0} rx={12.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <rect x={1370.0} y={y} width={370.0} height={60.0} rx={12.0} fill="none" stroke={ACCENT} stroke-width={3.0} opacity={solid} />
                        <rect x={1370.0} y={y} width={370.0} height={60.0} rx={12.0} fill="none" stroke={MUTED} stroke-width={2.0} stroke-dasharray="8 8" opacity={dashed} />
                        <rect x={1386.0} y={y + 12.0} width={44.0} height={36.0} rx={10.0} fill={badge_fill} />
                        <text x={1408.0} y={y + 38.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={badge_text} text-anchor="middle">{format!("{key}")}</text>
                        <text x={1448.0} y={y + 40.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK}>{RIGHT_NAMES[i]}</text>
                    </g>
                )
            })
            .collect();

        // One result group per join type; only the active phase is visible.
        let result_svg: Vec<_> = PHASES
            .iter()
            .map(|p| {
                let active = phase_active(t, p);
                let rows: Vec<_> = p
                    .rows
                    .iter()
                    .enumerate()
                    .map(|(i, row)| {
                        let appear = smooth(phase(t, p.start + 2.0 + i as f32 * 0.22, p.start + 2.5 + i as f32 * 0.22));
                        let y = 452.0 + i as f32 * 76.0;
                        let badge_fill = if row.matched { ACCENT } else { "#ffffff" };
                        let badge_stroke = if row.matched { ACCENT } else { MUTED };
                        let badge_text = if row.matched { "#ffffff" } else { MUTED };
                        let badge_dash = if row.matched { "0" } else { "6 6" };
                        let left_fill = if row.left == "NULL" { MUTED } else { INK };
                        let right_fill = if row.right == "NULL" { MUTED } else { INK };
                        fframes::svgr!(
                            <g opacity={appear} transform={Transform::translate((1.0 - appear) * 30.0, 0.0)}>
                                <rect x={680.0} y={y} width={560.0} height={60.0} rx={12.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                                <rect x={696.0} y={y + 12.0} width={44.0} height={36.0} rx={10.0} fill={badge_fill} stroke={badge_stroke} stroke-width={2.0} stroke-dasharray={badge_dash} />
                                <text x={718.0} y={y + 38.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={badge_text} text-anchor="middle">{row.key}</text>
                                <text x={758.0} y={y + 40.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={left_fill}>{row.left}</text>
                                <text x={930.0} y={y + 40.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={MUTED}>"="</text>
                                <text x={970.0} y={y + 40.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={right_fill}>{row.right}</text>
                            </g>
                        )
                    })
                    .collect();
                fframes::svgr!(
                    <g opacity={active}>
                        <text x={680.0} y={372.0} font-family={FONT} font-size={44.0} font-weight={WEIGHT} fill={ACCENT}>{p.label}</text>
                        <text x={680.0} y={406.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED}>{p.sub}</text>
                        {rows}
                    </g>
                )
            })
            .collect();

        let caption = caption_at(t);

        fframes::svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" viewBox={format!("0 0 {WIDTH} {HEIGHT}")} width={WIDTH} height={HEIGHT}>
                <rect width={WIDTH} height={HEIGHT} fill={BG} />
                <g opacity={fade_out}>
                    <text x={150.0} y={150.0} font-family={FONT} font-size={64.0} font-weight={WEIGHT} fill={INK} opacity={title_in}>
                        {self.title.as_str()}
                    </text>
                    <rect x={150.0} y={180.0} width={(120.0 * title_in).max(0.5)} height={6.0} rx={3.0} fill={ACCENT} />

                    <g opacity={tables_in}>
                        <rect x={left_panel.0} y={left_panel.1} width={left_panel.2} height={left_panel.3} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <text x={180.0} y={362.0} font-family={FONT} font-size={36.0} font-weight={WEIGHT} fill={INK}>"employees"</text>
                        <text x={180.0} y={392.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>"left table · key = id"</text>

                        <rect x={right_panel.0} y={right_panel.1} width={right_panel.2} height={right_panel.3} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <text x={1370.0} y={362.0} font-family={FONT} font-size={36.0} font-weight={WEIGHT} fill={INK}>"departments"</text>
                        <text x={1370.0} y={392.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>"right table · key = id"</text>
                    </g>

                    <g opacity={result_in}>
                        <rect x={result_panel.0} y={result_panel.1} width={result_panel.2} height={result_panel.3} rx={16.0} fill="#ffffff" stroke={BORDER} stroke-width={2.0} />
                        <rect x={result_panel.0} y={result_panel.1} width={result_panel.2} height={8.0} rx={4.0} fill={ACCENT} />
                        {result_svg}
                    </g>

                    {left_rows}
                    {right_rows}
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
