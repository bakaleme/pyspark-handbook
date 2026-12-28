//! Predicate pushdown: Spark moves the filter into the scan and uses per-file
//! min/max statistics to skip files that cannot match.
//! 44 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Transform, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct PredicatePushdownMedia, "media");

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
const ROW_FILL: &str = "#e9e5dc";
const SKIP_FILL: &str = "#f0ede6";
const SUCCESS: &str = "#0f766e";
const SUCCESS_SOFT: &str = "#e7f5f2";

const DURATION: f32 = 44.0;

// Six files, 1,000 rows each, already sorted by day. The filter asks for day
// 2026-06-09, which only the last file's [09, 10] range can contain.
const FILE_DAYS: [&str; 6] = ["01–02", "01–02", "03–04", "05–06", "07–08", "09–10"];
const FILE_XS: [f32; 6] = [150.0, 422.0, 694.0, 966.0, 1238.0, 1510.0];
const FILE_W: f32 = 248.0;

pub struct PredicatePushdownVideo<'a> {
    pub media: &'a PredicatePushdownMedia,
    pub title: String,
}

impl<'a> PredicatePushdownVideo<'a> {
    pub fn new(media: &'a PredicatePushdownMedia, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for PredicatePushdownVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("PredicatePushdownVideo").field("title", &self.title).finish()
    }
}

fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "A query asks for one day of sales, stored across six files."),
        (6.0, "Without pushdown, Spark opens every file and reads every row."),
        (12.0, "Predicate pushdown moves the filter down into the file scan."),
        (18.5, "Delta keeps min and max values for every column in every file."),
        (25.0, "Files whose range cannot match are skipped without reading them."),
        (31.0, "Only file 6 can contain day 09, so only file 6 is read."),
        (36.5, "The same idea on partitioned tables is called partition pruning."),
        (40.0, "Push filters down. Prune files. Read less data."),
    ];
    let mut current = captions[0].1;
    for (start, text) in captions {
        if seconds >= *start {
            current = text;
        }
    }
    current
}

impl Video for PredicatePushdownVideo<'_> {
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
        let query_in = frame.animate(&fframes::timeline!(at 0.4 => 1.2, animate 0.0_f32 => 1.0, ease));
        let scan_in = frame.animate(&fframes::timeline!(at 1.2 => 2.0, animate 0.0_f32 => 1.0, ease));
        let files_in = frame.animate(&fframes::timeline!(at 0.9 => 2.0, animate 0.0_f32 => 1.0, ease));
        let scan_all = frame.animate(&fframes::timeline!(at 6.0 => 10.5, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let push = frame.animate(&fframes::timeline!(at 12.0 => 14.5, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let skip = frame.animate(&fframes::timeline!(at 19.5 => 27.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let read_in = frame.animate(&fframes::timeline!(at 27.6 => 28.6, animate 0.0_f32 => 1.0, spring));
        let summary_in = frame.animate(&fframes::timeline!(at 34.0 => 35.0, animate 0.0_f32 => 1.0, ease));
        let fade_out = frame.animate(&fframes::timeline!(at 43.1 => 43.9, animate 1.0_f32 => 0.0, Easing::EaseIn));

        let diagram_op = 1.0 - summary_in;

        let query_svg = fframes::svgr!(
            <g opacity={query_in * diagram_op} transform={Transform::translate(0.0, (1.0 - query_in) * -16.0)}>
                <rect x={150.0} y={225.0} width={1620.0} height={100.0} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                <text x={190.0} y={289.0} font-family={FONT} font-size={38.0} font-weight={WEIGHT} fill={INK}>"SELECT * FROM sales"</text>
            </g>
        );

        // The filter chip starts inside the query card and slides down into
        // the scan bar, where it stays as a pushed-down predicate.
        let pill_dx = -960.0 * push;
        let pill_dy = 176.0 * push;
        let pill_opacity = (0.85 + 0.15 * push) * diagram_op;
        let pill_svg = fframes::svgr!(
            <g opacity={pill_opacity} transform={Transform::translate(pill_dx, pill_dy)}>
                <rect x={1150.0} y={244.0} width={590.0} height={62.0} rx={31.0} fill={ACCENT_SOFT} stroke={ACCENT} stroke-width={2.5} />
                <text x={1445.0} y={284.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"WHERE day = '2026-06-09'"</text>
            </g>
        );

        let scan_svg = fframes::svgr!(
            <g opacity={scan_in * diagram_op} transform={Transform::translate(0.0, (1.0 - scan_in) * 16.0)}>
                <rect x={150.0} y={400.0} width={1620.0} height={130.0} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                <g opacity={1.0 - push}>
                    <text x={190.0} y={450.0} font-family={FONT} font-size={34.0} font-weight={WEIGHT} fill={INK}>"Scan files"</text>
                    <text x={190.0} y={494.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED}>"read every file, then filter rows afterwards"</text>
                </g>
                <g opacity={push * (1.0 - read_in)}>
                    <text x={810.0} y={452.0} font-family={FONT} font-size={32.0} font-weight={WEIGHT} fill={INK}>"Filter pushed into the scan"</text>
                    <text x={810.0} y={494.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED}>"each row is checked while the file is read"</text>
                </g>
                <g opacity={read_in}>
                    <text x={810.0} y={452.0} font-family={FONT} font-size={32.0} font-weight={WEIGHT} fill={INK}>"File stats rule out 5 files"</text>
                    <text x={810.0} y={494.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED}>"min and max cannot match the filter"</text>
                </g>
            </g>
        );

        let chip_a = fframes::svgr!(
            <g opacity={(1.0 - scan_all) * diagram_op}>
                <rect x={1440.0} y={438.0} width={300.0} height={54.0} rx={27.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                <text x={1590.0} y={473.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle">"0 / 6 files"</text>
            </g>
        );
        let chip_b = fframes::svgr!(
            <g opacity={scan_all * (1.0 - read_in) * diagram_op}>
                <rect x={1440.0} y={438.0} width={300.0} height={54.0} rx={27.0} fill={ACCENT_SOFT} stroke={ACCENT} stroke-width={2.0} />
                <text x={1590.0} y={473.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"6 / 6 files"</text>
            </g>
        );
        let chip_c = fframes::svgr!(
            <g opacity={read_in * diagram_op}>
                <rect x={1440.0} y={438.0} width={300.0} height={54.0} rx={27.0} fill={SUCCESS_SOFT} stroke={SUCCESS} stroke-width={2.0} />
                <text x={1590.0} y={473.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"1 / 6 files"</text>
            </g>
        );

        // Data dots travel from each file up into the scan bar while the
        // "without pushdown" scan reads everything.
        let scan_dots: Vec<_> = (0..6)
            .filter_map(|index| {
                let start = index as f32 * 0.1;
                let p = ((scan_all - start) / (1.0 - start)).clamp(0.0, 1.0);
                if p <= 0.001 || p >= 0.999 {
                    return None;
                }
                let x = FILE_XS[index] + FILE_W / 2.0;
                let y = 600.0 - 64.0 * p;
                let opacity = ((p.min(1.0 - p)) * 40.0).clamp(0.0, 1.0);
                Some(fframes::svgr!(
                    <g opacity={opacity}>
                        <circle cx={x} cy={y} r={13.0} fill={ACCENT} />
                    </g>
                ))
            })
            .collect();

        // File cards. Each card dims and gets a "skip" pill when its min/max
        // range cannot contain day 09; the last card gets a "read" pill.
        let skip_ps: Vec<f32> = (0..6)
            .map(|index| {
                if index == 5 {
                    0.0
                } else {
                    let start = index as f32 * 0.12;
                    ((skip - start) / (1.0 - start)).clamp(0.0, 1.0)
                }
            })
            .collect();

        let file_svgs: Vec<_> = (0..6)
            .map(|index| {
                let start = index as f32 * 0.08;
                let appear = ((files_in - start) / (1.0 - start)).clamp(0.0, 1.0);
                let x = FILE_XS[index];
                let y = 600.0 + (1.0 - appear) * 18.0;
                let dim = 1.0 - 0.62 * skip_ps[index];
                let skip_p = skip_ps[index];
                let opacity = appear * dim * diagram_op;
                let bar_color = if index == 5 { ACCENT_SOFT } else { ROW_FILL };
                let is_last_opacity = if index == 5 { read_in } else { 0.0 };
                fframes::svgr!(
                    <g opacity={opacity}>
                        <rect x={x} y={y} width={FILE_W} height={230.0} rx={14.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <text x={x + 20.0} y={y + 42.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={INK}>{format!("file {}", index + 1)}</text>
                        <text x={x + 20.0} y={y + 80.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>{format!("day {}", FILE_DAYS[index])}</text>
                        <rect x={x + 20.0} y={y + 102.0} width={196.0} height={14.0} rx={7.0} fill={bar_color} />
                        <rect x={x + 20.0} y={y + 130.0} width={140.0} height={14.0} rx={7.0} fill={bar_color} />
                        <rect x={x + 20.0} y={y + 158.0} width={170.0} height={14.0} rx={7.0} fill={bar_color} />
                        <g opacity={skip_p}>
                            <rect x={x + 20.0} y={y + 186.0} width={92.0} height={32.0} rx={16.0} fill={SKIP_FILL} />
                            <text x={x + 66.0} y={y + 208.0} font-family={FONT} font-size={20.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle">"skip"</text>
                        </g>
                        <g opacity={is_last_opacity}>
                            <rect x={x + 20.0} y={y + 186.0} width={92.0} height={32.0} rx={16.0} fill={SUCCESS_SOFT} />
                            <text x={x + 66.0} y={y + 208.0} font-family={FONT} font-size={20.0} font-weight={WEIGHT} fill={SUCCESS} text-anchor="middle">"read"</text>
                        </g>
                    </g>
                )
            })
            .collect();

        // Accent border on the surviving file once it is chosen.
        let read_ring = fframes::svgr!(
            <g opacity={read_in * diagram_op}>
                <rect x={FILE_XS[5]} y={600.0} width={FILE_W} height={230.0} rx={14.0} fill="none" stroke={ACCENT} stroke-width={3.5} />
            </g>
        );

        // Closing comparison cards.
        let summary_y = 330.0 + (1.0 - summary_in) * 20.0;
        let without_card = fframes::svgr!(
            <g opacity={summary_in}>
                <rect x={150.0} y={summary_y} width={780.0} height={330.0} rx={18.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                <text x={196.0} y={summary_y + 66.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={MUTED}>"WITHOUT PUSHDOWN"</text>
                <text x={196.0} y={summary_y + 128.0} font-family={FONT} font-size={44.0} font-weight={WEIGHT} fill={INK}>"6 files · 6,000 rows read"</text>
                <rect x={196.0} y={summary_y + 168.0} width={688.0} height={22.0} rx={11.0} fill={ACCENT_SOFT} />
                <rect x={196.0} y={summary_y + 168.0} width={688.0} height={22.0} rx={11.0} fill={ACCENT} />
                <text x={196.0} y={summary_y + 238.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK_2}>"filter runs after reading everything"</text>
            </g>
        );
        let with_card = fframes::svgr!(
            <g opacity={summary_in}>
                <rect x={990.0} y={summary_y} width={780.0} height={330.0} rx={18.0} fill={PANEL} stroke={SUCCESS} stroke-width={2.0} />
                <text x={1036.0} y={summary_y + 66.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={SUCCESS}>"WITH PUSHDOWN"</text>
                <text x={1036.0} y={summary_y + 128.0} font-family={FONT} font-size={44.0} font-weight={WEIGHT} fill={INK}>"1 file · 1,000 rows read"</text>
                <rect x={1036.0} y={summary_y + 168.0} width={688.0} height={22.0} rx={11.0} fill={SUCCESS_SOFT} />
                <rect x={1036.0} y={summary_y + 168.0} width={(688.0_f32 / 6.0).max(0.5)} height={22.0} rx={11.0} fill={SUCCESS} />
                <text x={1036.0} y={summary_y + 238.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK_2}>"filter runs inside the scan — 17% read"</text>
            </g>
        );
        let note_svg = fframes::svgr!(
            <g opacity={summary_in}>
                <text x={960.0} y={summary_y + 410.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle">"On partitioned tables, the same idea is called partition pruning."</text>
            </g>
        );

        let caption = caption_at(t);

        fframes::svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" viewBox={format!("0 0 {WIDTH} {HEIGHT}")} width={WIDTH} height={HEIGHT}>
                <rect width={WIDTH} height={HEIGHT} fill={BG} />
                <g opacity={fade_out}>
                    <text x={150.0} y={150.0} font-family={FONT} font-size={64.0} font-weight={WEIGHT} fill={INK} opacity={title_in}>
                        "Predicate pushdown"
                    </text>
                    <rect x={150.0} y={180.0} width={(120.0 * title_in).max(0.5)} height={6.0} rx={3.0} fill={ACCENT} />

                    <g opacity={diagram_op}>
                        {query_svg}
                        {scan_svg}
                        {chip_a}
                        {chip_b}
                        {chip_c}
                        {file_svgs}
                        {read_ring}
                        {scan_dots}
                        {pill_svg}
                    </g>

                    {without_card}
                    {with_card}
                    {note_svg}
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
