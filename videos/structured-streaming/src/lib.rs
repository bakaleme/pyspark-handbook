//! Structured Streaming: an unbounded stream processed in small micro-batches,
//! checkpointed, and replayed after a crash to give exactly-once results.
//! 44 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Transform, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct StructuredStreamingMedia, "media");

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
const BAD: &str = "#b42318";
const BAD_SOFT: &str = "#fdeceb";

const DURATION: f32 = 44.0;

// Eight events arriving over time: A, B, A, B, A, B, A, B. Batches are 1-3,
// 4-6 and 7-8 (the last batch crashes, then replays).
const EVENT_KEYS: [&str; 8] = ["A", "B", "A", "B", "A", "B", "A", "B"];
const EVENT_ARRIVALS: [f32; 8] = [0.8, 1.5, 2.2, 9.6, 10.2, 10.8, 15.2, 15.8];

const EVENT_X: f32 = 174.0;
const EVENT_W: f32 = 332.0;
const EVENT_Y0: f32 = 350.0;
const EVENT_STEP: f32 = 54.0;
const QUERY_LEFT: f32 = 640.0;
const QUERY_CY: f32 = 440.0;
const QUERY_RIGHT: f32 = 1060.0;

pub struct StructuredStreamingVideo<'a> {
    pub media: &'a StructuredStreamingMedia,
    pub title: String,
}

impl<'a> StructuredStreamingVideo<'a> {
    pub fn new(media: &'a StructuredStreamingMedia, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for StructuredStreamingVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("StructuredStreamingVideo").field("title", &self.title).finish()
    }
}

fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "A stream is an endless table of new rows arriving over time."),
        (4.5, "Structured Streaming runs it as small, repeatable micro-batches."),
        (9.5, "Each batch reads new rows, updates the result and commits."),
        (13.0, "The checkpoint records the offsets read and the state of the job."),
        (17.5, "Now the worker crashes after reading batch 3, before committing."),
        (24.0, "On restart it reads the checkpoint and replays the same offsets."),
        (29.0, "The retry commits once, so the result stays exactly-once."),
        (33.5, "Replayable source + checkpoint + transactional sink = exactly-once."),
        (39.5, "Small batches, saved progress, exactly-once results."),
    ];
    let mut current = captions[0].1;
    for (start, text) in captions {
        if seconds >= *start {
            current = text;
        }
    }
    current
}

fn event_key_color(key: &str) -> &'static str {
    if key == "A" {
        ACCENT
    } else {
        INDIGO
    }
}

fn event_y(index: usize) -> f32 {
    EVENT_Y0 + index as f32 * EVENT_STEP
}

/// Quadratic travel from the right edge of an event row to the query box.
fn to_query_point(event_index: usize, p: f32) -> (f32, f32) {
    let sx = EVENT_X + EVENT_W;
    let sy = event_y(event_index) + 21.0;
    let tx = QUERY_LEFT;
    let ty = QUERY_CY;
    let cx = (sx + tx) / 2.0;
    let cy = 420.0;
    let x = (1.0 - p) * (1.0 - p) * sx + 2.0 * (1.0 - p) * p * cx + p * p * tx;
    let y = (1.0 - p) * (1.0 - p) * sy + 2.0 * (1.0 - p) * p * cy + p * p * ty;
    (x, y)
}

impl Video for StructuredStreamingVideo<'_> {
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

        let title_in = frame.animate(&fframes::timeline!(at 0.1 => 0.9, animate 0.0_f32 => 1.0, ease));
        let panels_in = frame.animate(&fframes::timeline!(at 0.3 => 1.3, animate 0.0_f32 => 1.0, ease));

        // Batch 1
        let b1_hi = frame.animate(&fframes::timeline!(at 4.6 => 5.2, animate 0.0_f32 => 1.0, ease));
        let b1_move = frame.animate(&fframes::timeline!(at 5.0 => 6.6, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let b1_commit = frame.animate(&fframes::timeline!(at 6.8 => 7.8, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let b1_done = frame.animate(&fframes::timeline!(at 8.0 => 8.4, animate 0.0_f32 => 1.0, ease));

        // Batch 2
        let b2_hi = frame.animate(&fframes::timeline!(at 11.0 => 11.6, animate 0.0_f32 => 1.0, ease));
        let b2_move = frame.animate(&fframes::timeline!(at 11.4 => 13.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let b2_commit = frame.animate(&fframes::timeline!(at 13.2 => 14.2, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let b2_done = frame.animate(&fframes::timeline!(at 14.4 => 14.8, animate 0.0_f32 => 1.0, ease));

        // Batch 3: first attempt crashes, replay commits.
        let b3_hi = frame.animate(&fframes::timeline!(at 15.6 => 16.2, animate 0.0_f32 => 1.0, ease));
        let b3_move = frame.animate(&fframes::timeline!(at 16.0 => 17.6, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let crash_on = frame.animate(&fframes::timeline!(at 17.6 => 18.1, animate 0.0_f32 => 1.0, ease));
        let crash_off = frame.animate(&fframes::timeline!(at 24.0 => 24.6, animate 0.0_f32 => 1.0, ease));
        let b3_replay = frame.animate(&fframes::timeline!(at 25.4 => 27.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let b3_commit = frame.animate(&fframes::timeline!(at 27.2 => 28.2, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let b3_done = frame.animate(&fframes::timeline!(at 28.4 => 28.8, animate 0.0_f32 => 1.0, ease));

        let summary_in = frame.animate(&fframes::timeline!(at 33.0 => 34.0, animate 0.0_f32 => 1.0, ease));
        let fade_out = frame.animate(&fframes::timeline!(at 43.1 => 43.9, animate 1.0_f32 => 0.0, Easing::EaseIn));

        let diagram_op = 1.0 - summary_in;
        let crash_vis = crash_on * (1.0 - crash_off) * diagram_op;
        let restart_vis = crash_off * (1.0 - b3_done) * diagram_op;

        // ---------- Input stream panel ----------
        let stream_panel = fframes::svgr!(
            <g opacity={panels_in * diagram_op}>
                <rect x={150.0} y={270.0} width={380.0} height={560.0} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                <text x={174.0} y={314.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK}>"input stream"</text>
                <text x={506.0} y={314.0} font-family={FONT} font-size={20.0} font-weight={WEIGHT} fill={MUTED} text-anchor="end">"unbounded"</text>
            </g>
        );

        let event_svgs: Vec<_> = (0..8)
            .map(|index| {
                let appear = ((t - EVENT_ARRIVALS[index]) / 0.6).clamp(0.0, 1.0);
                if appear <= 0.001 {
                    return fframes::svgr!(<g />);
                }
                let y = event_y(index);
                let key = EVENT_KEYS[index];
                let hi = if index < 3 {
                    b1_hi * (1.0 - b1_done)
                } else if index < 6 {
                    b2_hi * (1.0 - b2_done)
                } else {
                    b3_hi * (1.0 - b3_done)
                };
                let opacity = appear * diagram_op;
                fframes::svgr!(
                    <g opacity={opacity}>
                        <rect x={EVENT_X} y={y} width={EVENT_W} height={42.0} rx={10.0} fill={PANEL} stroke={BORDER} stroke-width={1.8} />
                        <text x={EVENT_X + 18.0} y={y + 29.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={INK}>{format!("event {}", index + 1)}</text>
                        <circle cx={EVENT_X + 236.0} cy={y + 21.0} r={9.0} fill={event_key_color(key)} />
                        <text x={EVENT_X + 254.0} y={y + 29.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={INK}>{format!("user {key}")}</text>
                        <rect x={EVENT_X} y={y} width={EVENT_W} height={42.0} rx={10.0} fill={ACCENT_SOFT} opacity={hi * 0.55} />
                        <rect x={EVENT_X} y={y} width={EVENT_W} height={42.0} rx={10.0} fill="none" stroke={ACCENT} stroke-width={2.5} opacity={hi} />
                    </g>
                )
            })
            .collect();

        // ---------- Query, checkpoint and result panels ----------
        let query_svg = fframes::svgr!(
            <g opacity={panels_in * diagram_op}>
                <rect x={640.0} y={360.0} width={420.0} height={160.0} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                <text x={664.0} y={404.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED}>"query"</text>
                <text x={664.0} y={452.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK}>"groupBy(user).count()"</text>
                <text x={664.0} y={494.0} font-family={FONT} font-size={21.0} font-weight={WEIGHT} fill={MUTED}>"stateful aggregation over time"</text>
            </g>
        );

        let crash_svg = fframes::svgr!(
            <g opacity={crash_vis}>
                <rect x={640.0} y={360.0} width={420.0} height={160.0} rx={16.0} fill={BAD_SOFT} stroke={BAD} stroke-width={3.0} />
                <rect x={640.0} y={545.0} width={420.0} height={50.0} rx={25.0} fill={BAD_SOFT} stroke={BAD} stroke-width={2.0} />
                <text x={850.0} y={579.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={BAD} text-anchor="middle">"worker crashed"</text>
            </g>
        );
        let restart_svg = fframes::svgr!(
            <g opacity={restart_vis}>
                <rect x={640.0} y={545.0} width={420.0} height={50.0} rx={25.0} fill={SUCCESS_SOFT} stroke={SUCCESS} stroke-width={2.0} />
                <text x={850.0} y={579.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={SUCCESS} text-anchor="middle">"restarted from checkpoint"</text>
            </g>
        );

        let checkpoint_state = |opacity: f32, text: &'static str| -> Svgr<'a> {
            fframes::svgr!(
                <g opacity={opacity}>
                    <text x={664.0} y={696.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={INK}>{text}</text>
                </g>
            )
        };
        let checkpoint_svg = fframes::svgr!(
            <g opacity={panels_in * diagram_op}>
                <rect x={640.0} y={620.0} width={420.0} height={170.0} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                <text x={664.0} y={662.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK}>"checkpoint"</text>
                <text x={664.0} y={736.0} font-family={FONT} font-size={21.0} font-weight={WEIGHT} fill={MUTED}>"offsets read  ·  state of the job"</text>
            </g>
        );
        let checkpoint_texts: Vec<_> = vec![
            checkpoint_state((1.0 - b1_done) * diagram_op, "no batches yet"),
            checkpoint_state(b1_done * (1.0 - b2_done) * diagram_op, "offset 3 · state saved"),
            checkpoint_state(b2_done * (1.0 - b3_done) * diagram_op, "offset 6 · state saved"),
            checkpoint_state(b3_done * diagram_op, "offset 8 · replayed"),
        ];

        let result_panel = fframes::svgr!(
            <g opacity={panels_in * diagram_op}>
                <rect x={1180.0} y={330.0} width={590.0} height={460.0} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                <text x={1210.0} y={378.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK}>"result table"</text>
                <text x={1740.0} y={378.0} font-family={FONT} font-size={20.0} font-weight={WEIGHT} fill={MUTED} text-anchor="end">"count"</text>
                <rect x={1210.0} y={416.0} width={530.0} height={90.0} rx={14.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                <circle cx={1258.0} cy={461.0} r={18.0} fill={ACCENT} />
                <text x={1258.0} y={468.0} font-family={FONT} font-size={21.0} font-weight={WEIGHT} fill={PANEL} text-anchor="middle">"A"</text>
                <text x={1296.0} y={472.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK}>"user A"</text>
                <rect x={1210.0} y={524.0} width={530.0} height={90.0} rx={14.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                <circle cx={1258.0} cy={569.0} r={18.0} fill={INDIGO} />
                <text x={1258.0} y={576.0} font-family={FONT} font-size={21.0} font-weight={WEIGHT} fill={PANEL} text-anchor="middle">"B"</text>
                <text x={1296.0} y={580.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK}>"user B"</text>
                <text x={1210.0} y={748.0} font-family={FONT} font-size={21.0} font-weight={WEIGHT} fill={MUTED}>"updated by every committed batch"</text>
            </g>
        );

        // Counts for the four states: (0,0) -> (2,1) -> (3,3) -> (4,4).
        let count_states: [((&'static str, &'static str), f32); 4] = [
            (("0", "0"), (1.0 - b1_done) * diagram_op),
            (("2", "1"), b1_done * (1.0 - b2_done) * diagram_op),
            (("3", "3"), b2_done * (1.0 - b3_done) * diagram_op),
            (("4", "4"), b3_done * diagram_op),
        ];
        let count_svgs: Vec<_> = count_states
            .iter()
            .map(|((a, b), opacity)| {
                fframes::svgr!(
                    <g opacity={*opacity}>
                        <text x={1740.0} y={492.0} font-family={FONT} font-size={62.0} font-weight={WEIGHT} fill={ACCENT} text-anchor="end">{*a}</text>
                        <text x={1740.0} y={600.0} font-family={FONT} font-size={62.0} font-weight={WEIGHT} fill={INDIGO} text-anchor="end">{*b}</text>
                    </g>
                )
            })
            .collect();

        // ---------- Batch pills above the query ----------
        let pill = |opacity: f32, text: &'static str, fill: &'static str, stroke: &'static str| -> Svgr<'a> {
            fframes::svgr!(
                <g opacity={opacity}>
                    <rect x={700.0} y={292.0} width={300.0} height={50.0} rx={25.0} fill={fill} stroke={stroke} stroke-width={2.0} />
                    <text x={850.0} y={325.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">{text}</text>
                </g>
            )
        };
        let pill1 = pill(b1_hi * (1.0 - b1_done) * diagram_op, "micro-batch 1", ACCENT_SOFT, ACCENT);
        let pill2 = pill(b2_hi * (1.0 - b2_done) * diagram_op, "micro-batch 2", ACCENT_SOFT, ACCENT);
        let pill3 = pill(b3_hi * (1.0 - b3_done) * (1.0 - crash_off) * diagram_op, "micro-batch 3", ACCENT_SOFT, ACCENT);
        let pill4 = pill(b3_hi * (1.0 - b3_done) * crash_off * diagram_op, "micro-batch 3 · replay", SUCCESS_SOFT, SUCCESS);

        // ---------- Moving dots ----------
        // Event rows -> query for one batch; up to three dots, staggered.
        let move_dots = |indices: &[usize], progress: f32| -> Vec<Svgr<'a>> {
            indices
                .iter()
                .enumerate()
                .filter_map(|(slot, &event_index)| {
                    let stagger = slot as f32 * 0.12;
                    let p = ((progress - stagger) / (1.0 - stagger)).clamp(0.0, 1.0);
                    if p <= 0.001 || p >= 0.999 {
                        return None;
                    }
                    let (x, y) = to_query_point(event_index, p);
                    let opacity = ((p.min(1.0 - p)) * 40.0).clamp(0.0, 1.0) * diagram_op;
                    Some(fframes::svgr!(
                        <g opacity={opacity}>
                            <circle cx={x} cy={y} r={12.0} fill={ACCENT} />
                        </g>
                    ))
                })
                .collect()
        };
        let b1_dots = move_dots(&[0, 1, 2], b1_move);
        let b2_dots = move_dots(&[3, 4, 5], b2_move);
        let b3_dots = move_dots(&[6, 7], b3_move);
        let b3_replay_dots = move_dots(&[6, 7], b3_replay);

        // One dot from query to result and one from query to checkpoint on commit.
        let commit_dots = |progress: f32| -> Vec<Svgr<'a>> {
            if progress <= 0.001 || progress >= 0.999 {
                return vec![];
            }
            let opacity = ((progress.min(1.0 - progress)) * 40.0).clamp(0.0, 1.0) * diagram_op;
            let result_x = QUERY_RIGHT + 120.0 * progress;
            let checkpoint_y = 520.0 + 100.0 * progress;
            vec![
                fframes::svgr!(
                    <g opacity={opacity}>
                        <circle cx={result_x} cy={QUERY_CY} r={12.0} fill={SUCCESS} />
                    </g>
                ),
                fframes::svgr!(
                    <g opacity={opacity}>
                        <circle cx={850.0} cy={checkpoint_y} r={12.0} fill={SUCCESS} />
                    </g>
                ),
            ]
        };
        let mut commit_all: Vec<Svgr<'a>> = Vec::new();
        commit_all.extend(commit_dots(b1_commit));
        commit_all.extend(commit_dots(b2_commit));
        commit_all.extend(commit_dots(b3_commit));

        // ---------- Closing equation ----------
        let sy = 350.0 + (1.0 - summary_in) * 20.0;
        let eq_box = |x: f32, title: &'static str, sub: &'static str, stroke: &'static str| -> Svgr<'a> {
            fframes::svgr!(
                <g opacity={summary_in}>
                    <rect x={x} y={sy} width={470.0} height={210.0} rx={18.0} fill={PANEL} stroke={stroke} stroke-width={2.0} />
                    <text x={x + 36.0} y={sy + 88.0} font-family={FONT} font-size={36.0} font-weight={WEIGHT} fill={INK}>{title}</text>
                    <text x={x + 36.0} y={sy + 138.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={INK_2}>{sub}</text>
                </g>
            )
        };
        let eq1 = eq_box(150.0, "Replayable source", "the same offsets can be read again", BORDER);
        let eq2 = eq_box(725.0, "Checkpoint", "offsets read and state, saved", ACCENT);
        let eq3 = eq_box(1300.0, "Transactional sink", "commits once, idempotently", SUCCESS);
        let eq_plus = fframes::svgr!(
            <g opacity={summary_in}>
                <text x={672.0} y={sy + 122.0} font-family={FONT} font-size={48.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle">"+"</text>
                <text x={1247.0} y={sy + 122.0} font-family={FONT} font-size={48.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle">"+"</text>
                <text x={960.0} y={sy + 330.0} font-family={FONT} font-size={52.0} font-weight={WEIGHT} fill={ACCENT} text-anchor="middle">"= exactly-once results"</text>
            </g>
        );

        let caption = caption_at(t);

        fframes::svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" viewBox={format!("0 0 {WIDTH} {HEIGHT}")} width={WIDTH} height={HEIGHT}>
                <rect width={WIDTH} height={HEIGHT} fill={BG} />
                <g opacity={fade_out}>
                    <text x={150.0} y={150.0} font-family={FONT} font-size={64.0} font-weight={WEIGHT} fill={INK} opacity={title_in}>
                        "Structured Streaming"
                    </text>
                    <rect x={150.0} y={180.0} width={(120.0 * title_in).max(0.5)} height={6.0} rx={3.0} fill={ACCENT} />

                    <g opacity={diagram_op}>
                        {stream_panel}
                        {event_svgs}
                        {query_svg}
                        {crash_svg}
                        {restart_svg}
                        {checkpoint_svg}
                        <g opacity={panels_in}>
                            {checkpoint_texts}
                        </g>
                        {result_panel}
                        <g opacity={panels_in}>
                            {count_svgs}
                        </g>
                        {pill1}
                        {pill2}
                        {pill3}
                        {pill4}
                        {b1_dots}
                        {b2_dots}
                        {b3_dots}
                        {b3_replay_dots}
                        {commit_all}
                    </g>

                    {eq1}
                    {eq2}
                    {eq3}
                    {eq_plus}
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
