//! Cache vs persist: two actions on the same DataFrame either recompute the
//! whole pipeline twice, or reuse a cached result; persist() picks the level.
//! 44 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Transform, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct CacheVsPersistMedia, "media");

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

const DURATION: f32 = 44.0;

// Elbow paths the data dots follow. Each point is the centre of a stage box.
const RUN_COUNT: [(f32, f32); 6] = [(260.0, 390.0), (525.0, 390.0), (805.0, 390.0), (1010.0, 390.0), (1010.0, 315.0), (1100.0, 315.0)];
const RUN_AVG: [(f32, f32); 6] = [(260.0, 390.0), (525.0, 390.0), (805.0, 390.0), (1010.0, 390.0), (1010.0, 465.0), (1100.0, 465.0)];
const STORE: [(f32, f32); 4] = [(260.0, 390.0), (525.0, 390.0), (805.0, 390.0), (805.0, 690.0)];
const READ_COUNT: [(f32, f32); 3] = [(1100.0, 700.0), (1230.0, 700.0), (1230.0, 360.0)];
const READ_AVG: [(f32, f32); 3] = [(1100.0, 700.0), (1320.0, 700.0), (1320.0, 510.0)];

fn point_on_path(points: &[(f32, f32)], t: f32) -> (f32, f32) {
    let t = t.clamp(0.0, 1.0);
    let segments = (points.len() - 1) as f32;
    let scaled = t * segments;
    let index = (scaled.floor() as usize).min(points.len() - 2);
    let local = scaled - index as f32;
    let (x1, y1) = points[index];
    let (x2, y2) = points[index + 1];
    (x1 + (x2 - x1) * local, y1 + (y2 - y1) * local)
}

pub struct CacheVsPersistVideo<'a> {
    pub media: &'a CacheVsPersistMedia,
    pub title: String,
}

impl<'a> CacheVsPersistVideo<'a> {
    pub fn new(media: &'a CacheVsPersistMedia, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for CacheVsPersistVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("CacheVsPersistVideo").field("title", &self.title).finish()
    }
}

fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "Two actions read the same DataFrame."),
        (6.0, "Without cache, the first action runs the whole pipeline."),
        (12.0, "The second action runs the whole pipeline again. Twice the work."),
        (17.5, "clean.cache() stores the first result in memory and on disk."),
        (22.0, "The next action reads the cache instead of scanning the source again."),
        (27.0, "cache() is persist(MEMORY_AND_DISK). persist() lets you choose the level."),
        (32.5, "Unpersist when the DataFrame is no longer needed to free memory."),
        (38.5, "Cache reused, expensive results — not one-off DataFrames."),
    ];
    let mut current = captions[0].1;
    for (start, text) in captions {
        if seconds >= *start {
            current = text;
        }
    }
    current
}

struct StageBox {
    x: f32,
    y: f32,
    w: f32,
    h: f32,
    title: &'static str,
    sub: &'static str,
    accent: bool,
}

impl Video for CacheVsPersistVideo<'_> {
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
        let pipeline_in = frame.animate(&fframes::timeline!(at 0.4 => 1.6, animate 0.0_f32 => 1.0, ease));
        let actions_in = frame.animate(&fframes::timeline!(at 1.4 => 2.2, animate 0.0_f32 => 1.0, ease));
        let chip_in = frame.animate(&fframes::timeline!(at 0.9 => 1.5, animate 0.0_f32 => 1.0, ease));
        let run1 = frame.animate(&fframes::timeline!(at 6.0 => 10.5, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let run1_done = frame.animate(&fframes::timeline!(at 10.5 => 11.0, animate 0.0_f32 => 1.0, ease));
        let run2 = frame.animate(&fframes::timeline!(at 12.0 => 16.5, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let cache_in = frame.animate(&fframes::timeline!(at 17.0 => 18.2, animate 0.0_f32 => 1.0, spring));
        let store = frame.animate(&fframes::timeline!(at 18.5 => 22.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let read_count = frame.animate(&fframes::timeline!(at 22.2 => 24.4, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let read_avg = frame.animate(&fframes::timeline!(at 24.5 => 26.7, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let summary_in = frame.animate(&fframes::timeline!(at 28.8 => 29.8, animate 0.0_f32 => 1.0, ease));
        let fade_out = frame.animate(&fframes::timeline!(at 43.1 => 43.9, animate 1.0_f32 => 0.0, Easing::EaseIn));

        let diagram_op = 1.0 - summary_in;
        let cache_op = cache_in * diagram_op;

        let stages = [
            StageBox { x: 150.0, y: 330.0, w: 220.0, h: 120.0, title: "events", sub: "source files", accent: false },
            StageBox { x: 430.0, y: 330.0, w: 190.0, h: 120.0, title: "filter", sub: "keep paid", accent: false },
            StageBox { x: 680.0, y: 330.0, w: 250.0, h: 120.0, title: "withColumn", sub: "add tax", accent: true },
            StageBox { x: 1100.0, y: 270.0, w: 300.0, h: 90.0, title: "count()", sub: "action 1", accent: false },
            StageBox { x: 1100.0, y: 420.0, w: 300.0, h: 90.0, title: "avg(amount)", sub: "action 2", accent: false },
        ];

        let stage_svgs: Vec<_> = (0..3)
            .map(|index| {
                let stage = &stages[index];
                let stagger = index as f32 * 0.1;
                let op = ((pipeline_in - stagger) / (1.0 - stagger)).clamp(0.0, 1.0);
                fframes::svgr!(
                    <g opacity={op}>
                        <rect x={stage.x} y={stage.y} width={stage.w} height={stage.h} rx={14.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <rect x={stage.x} y={stage.y} width={stage.w} height={8.0} rx={4.0} fill={if stage.accent { ACCENT } else { BORDER }} />
                        <text x={stage.x + 22.0} y={stage.y + 62.0} font-family={FONT} font-size={32.0} font-weight={WEIGHT} fill={INK}>{stage.title}</text>
                        <text x={stage.x + 22.0} y={stage.y + 98.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>{stage.sub}</text>
                    </g>
                )
            })
            .collect();

        let action_svgs: Vec<_> = (3..5)
            .map(|index| {
                let stage = &stages[index];
                let stagger = (index - 3) as f32 * 0.1;
                let op = ((actions_in - stagger) / (1.0 - stagger)).clamp(0.0, 1.0);
                fframes::svgr!(
                    <g opacity={op}>
                        <rect x={stage.x} y={stage.y} width={stage.w} height={stage.h} rx={14.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <text x={stage.x + 24.0} y={stage.y + 44.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK}>{stage.title}</text>
                        <text x={stage.x + 24.0} y={stage.y + 76.0} font-family={FONT} font-size={20.0} font-weight={WEIGHT} fill={MUTED}>{stage.sub}</text>
                    </g>
                )
            })
            .collect();

        // Connector lines between the stages.
        let lines_svg = fframes::svgr!(
            <g opacity={pipeline_in * diagram_op}>
                <line x1={370.0} y1={390.0} x2={430.0} y2={390.0} stroke={BORDER} stroke-width={3.0} />
                <line x1={620.0} y1={390.0} x2={680.0} y2={390.0} stroke={BORDER} stroke-width={3.0} />
                <line x1={930.0} y1={390.0} x2={1010.0} y2={390.0} stroke={BORDER} stroke-width={3.0} />
                <line x1={1010.0} y1={390.0} x2={1010.0} y2={315.0} stroke={BORDER} stroke-width={3.0} />
                <line x1={1010.0} y1={315.0} x2={1100.0} y2={315.0} stroke={BORDER} stroke-width={3.0} />
                <line x1={1010.0} y1={390.0} x2={1010.0} y2={465.0} stroke={BORDER} stroke-width={3.0} />
                <line x1={1010.0} y1={465.0} x2={1100.0} y2={465.0} stroke={BORDER} stroke-width={3.0} />
            </g>
        );

        // Cache box and its connector from withColumn.
        let cache_svg = fframes::svgr!(
            <g opacity={cache_op} transform={Transform::translate(0.0, (1.0 - cache_in) * 16.0)}>
                <line x1={805.0} y1={450.0} x2={805.0} y2={640.0} stroke={ACCENT} stroke-width={3.0} stroke-dasharray="8 8" />
                <rect x={580.0} y={640.0} width={520.0} height={120.0} rx={16.0} fill={PANEL} stroke={ACCENT} stroke-width={2.5} />
                <text x={606.0} y={688.0} font-family={FONT} font-size={32.0} font-weight={WEIGHT} fill={INK}>"cache"</text>
                <text x={606.0} y={728.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>"clean.cache()  ·  memory and disk"</text>
                <circle cx={946.0} cy={690.0} r={14.0} fill={ACCENT} opacity={((store - 0.72) / 0.08).clamp(0.0, 1.0)} />
                <circle cx={984.0} cy={690.0} r={14.0} fill={SUCCESS} opacity={((store - 0.80) / 0.08).clamp(0.0, 1.0)} />
                <circle cx={1022.0} cy={690.0} r={14.0} fill={INDIGO} opacity={((store - 0.88) / 0.08).clamp(0.0, 1.0)} />
            </g>
        );

        // Dotted guide from the cache to the two actions, shown while reading.
        let read_guides = fframes::svgr!(
            <g opacity={cache_op}>
                <polyline points="1100,700 1230,700 1230,360" fill="none" stroke={SUCCESS} stroke-width={3.0} stroke-dasharray="6 8" opacity={((read_count - 0.0) * 4.0).clamp(0.0, 1.0) * (1.0 - read_count).max(0.35)} />
                <polyline points="1100,700 1320,700 1320,510" fill="none" stroke={SUCCESS} stroke-width={3.0} stroke-dasharray="6 8" opacity={((read_avg - 0.0) * 4.0).clamp(0.0, 1.0) * (1.0 - read_avg).max(0.35)} />
            </g>
        );

        // Dots along a path: three particles, staggered.
        let make_dots = |path: &[(f32, f32)], progress: f32| -> Vec<Svgr<'a>> {
            (0..3)
                .filter_map(|index| {
                    let stagger = index as f32 * 0.09;
                    let p = ((progress - stagger) / (1.0 - stagger)).clamp(0.0, 1.0);
                    if p <= 0.001 || p >= 0.999 {
                        return None;
                    }
                    let (x, y) = point_on_path(path, p);
                    let opacity = ((p.min(1.0 - p)) * 40.0).clamp(0.0, 1.0);
                    Some(fframes::svgr!(
                        <g opacity={opacity}>
                            <circle cx={x} cy={y} r={13.0} fill={ACCENT} />
                        </g>
                    ))
                })
                .collect()
        };

        let run1_dots = make_dots(&RUN_COUNT, run1);
        let run2_dots = make_dots(&RUN_AVG, run2);
        let store_dots = make_dots(&STORE, store);
        let read_count_dots = make_dots(&READ_COUNT, read_count);
        let read_avg_dots = make_dots(&READ_AVG, read_avg);

        // Small "ran twice" badge under the source when there is no cache.
        let twice_svg = fframes::svgr!(
            <g opacity={run1_done * (1.0 - cache_in)}>
                <rect x={150.0} y={480.0} width={300.0} height={48.0} rx={24.0} fill={ACCENT_SOFT} stroke={ACCENT} stroke-width={2.0} />
                <text x={300.0} y={512.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"pipeline ran twice"</text>
            </g>
        );

        let without_chip = fframes::svgr!(
            <g opacity={chip_in * (1.0 - cache_in)}>
                <rect x={1330.0} y={100.0} width={440.0} height={62.0} rx={31.0} fill={ACCENT_SOFT} stroke={ACCENT} stroke-width={2.0} />
                <text x={1550.0} y={140.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"WITHOUT CACHE"</text>
            </g>
        );
        let with_chip = fframes::svgr!(
            <g opacity={chip_in * cache_in}>
                <rect x={1330.0} y={100.0} width={440.0} height={62.0} rx={31.0} fill={SUCCESS_SOFT} stroke={SUCCESS} stroke-width={2.0} />
                <text x={1550.0} y={140.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"WITH CACHE"</text>
            </g>
        );

        // Closing summary: cache(), persist(level) and when caching pays off.
        let sy = 300.0 + (1.0 - summary_in) * 20.0;
        let cache_card = fframes::svgr!(
            <g opacity={summary_in}>
                <rect x={150.0} y={sy} width={780.0} height={230.0} rx={18.0} fill={PANEL} stroke={ACCENT} stroke-width={2.0} />
                <text x={194.0} y={sy + 62.0} font-family={FONT} font-size={38.0} font-weight={WEIGHT} fill={INK}>"clean.cache()"</text>
                <text x={194.0} y={sy + 112.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={ACCENT}>"= persist(MEMORY_AND_DISK)"</text>
                <text x={194.0} y={sy + 166.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={INK_2}>"computed once on the first action, then reused"</text>
            </g>
        );
        let persist_card = fframes::svgr!(
            <g opacity={summary_in}>
                <rect x={990.0} y={sy} width={780.0} height={230.0} rx={18.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                <text x={1034.0} y={sy + 62.0} font-family={FONT} font-size={38.0} font-weight={WEIGHT} fill={INK}>"clean.persist(level)"</text>
                <text x={1034.0} y={sy + 112.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK_2}>"MEMORY_ONLY  ·  MEMORY_AND_DISK  ·  DISK_ONLY"</text>
                <text x={1034.0} y={sy + 166.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={INK_2}>"call clean.unpersist() when you are done"</text>
            </g>
        );
        let when_card = fframes::svgr!(
            <g opacity={summary_in}>
                <rect x={150.0} y={sy + 262.0} width={1620.0} height={150.0} rx={18.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                <text x={194.0} y={sy + 312.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={ACCENT}>"CACHE WHEN"</text>
                <text x={194.0} y={sy + 366.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK}>"·  reused by several actions"</text>
                <text x={700.0} y={sy + 366.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK}>"·  expensive to rebuild"</text>
                <text x={1130.0} y={sy + 366.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK}>"·  fits in memory"</text>
            </g>
        );

        let caption = caption_at(t);

        fframes::svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" viewBox={format!("0 0 {WIDTH} {HEIGHT}")} width={WIDTH} height={HEIGHT}>
                <rect width={WIDTH} height={HEIGHT} fill={BG} />
                <g opacity={fade_out}>
                    <text x={150.0} y={150.0} font-family={FONT} font-size={64.0} font-weight={WEIGHT} fill={INK} opacity={title_in}>
                        "Cache vs persist"
                    </text>
                    <rect x={150.0} y={180.0} width={(120.0 * title_in).max(0.5)} height={6.0} rx={3.0} fill={ACCENT} />

                    {without_chip}
                    {with_chip}

                    <g opacity={diagram_op}>
                        {lines_svg}
                        {stage_svgs}
                        {action_svgs}
                        {twice_svg}
                        {cache_svg}
                        {read_guides}
                    </g>
                    {run1_dots}
                    {run2_dots}
                    {store_dots}
                    {read_count_dots}
                    {read_avg_dots}

                    {cache_card}
                    {persist_card}
                    {when_card}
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
