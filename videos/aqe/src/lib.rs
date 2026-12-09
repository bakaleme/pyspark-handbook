//! Adaptive Query Execution: runtime statistics re-plan the query.
//! 48 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct AqeMedia, "media");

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

const DURATION: f32 = 48.0;

pub struct AqeVideo<'a> {
    pub media: &'a AqeMedia,
    pub title: String,
}

impl<'a> AqeVideo<'a> {
    pub fn new(media: &'a AqeMedia, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for AqeVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("AqeVideo").field("title", &self.title).finish()
    }
}

fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "The plan is built before any data is read."),
        (5.0, "AQE collects real statistics while the job runs."),
        (12.0, "48 million rows on one side, 190 on the other."),
        (22.0, "The tiny side is broadcast to every task."),
        (29.0, "No shuffle of the big table: each task joins locally."),
        (33.8, "Small shuffle partitions get coalesced too."),
        (39.0, "Fewer, bigger partitions mean fewer tasks."),
        (43.0, "AQE re-plans the query at runtime, using facts."),
    ];
    let mut current = captions[0].1;
    for (start, text) in captions {
        if seconds >= *start {
            current = text;
        }
    }
    current
}

impl Video for AqeVideo<'_> {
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
        let fade_out = frame.animate(&fframes::timeline!(at 47.0 => 47.8, animate 1.0_f32 => 0.0, Easing::EaseIn));

        // Scene 1: the plan and the runtime statistics.
        let s1_in = frame.animate(&fframes::timeline!(at 4.2 => 5.0, animate 0.0_f32 => 1.0, ease));
        let s1_out = frame.animate(&fframes::timeline!(at 21.0 => 21.8, animate 1.0_f32 => 0.0, Easing::EaseIn));
        let s1_op = s1_in * s1_out;
        let bars = frame.animate(&fframes::timeline!(at 6.0 => 9.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let note_in = frame.animate(&fframes::timeline!(at 12.0, animate 0.0_f32 => 1.0, spring));

        // Scene 2: the broadcast join decision.
        let s2_in = frame.animate(&fframes::timeline!(at 22.0 => 22.8, animate 0.0_f32 => 1.0, ease));
        let s2_out = frame.animate(&fframes::timeline!(at 32.2 => 33.0, animate 1.0_f32 => 0.0, Easing::EaseIn));
        let s2_op = s2_in * s2_out;
        let copy = frame.animate(&fframes::timeline!(at 24.0 => 28.5, animate 0.0_f32 => 1.0, Easing::EaseInOut));

        // Scene 3: coalescing the small shuffle partitions.
        let s3_in = frame.animate(&fframes::timeline!(at 33.8 => 34.6, animate 0.0_f32 => 1.0, ease));
        let s3_out = frame.animate(&fframes::timeline!(at 41.5 => 42.3, animate 1.0_f32 => 0.0, Easing::EaseIn));
        let s3_op = s3_in * s3_out;
        let merge = frame.animate(&fframes::timeline!(at 36.5 => 39.5, animate 0.0_f32 => 1.0, Easing::EaseInOut));

        let summary_in = frame.animate(&fframes::timeline!(at 42.6, animate 0.0_f32 => 1.0, spring));

        // Scene 1 geometry.
        let orders = (150.0, 290.0, 300.0, 110.0);
        let customers = (560.0, 290.0, 300.0, 110.0);
        let exchange = (150.0, 460.0, 710.0, 76.0);
        let join = (260.0, 610.0, 490.0, 120.0);
        let output = (260.0, 790.0, 490.0, 90.0);
        let stats = (1000.0, 270.0, 770.0, 610.0);

        // Scene 2 geometry: four join tasks, each gets one copy of the small side.
        let task_x0 = 315.0;
        let task_y = 320.0;
        let task_w = 300.0;
        let task_h = 170.0;
        let task_gap = 30.0;
        let small = (760.0, 660.0, 400.0, 90.0);

        let tasks: Vec<usize> = (0..4).collect();
        let copies: Vec<_> = tasks
            .iter()
            .map(|i| {
                let i = *i;
                let stagger = i as f32 * 0.15;
                let p = ((copy - stagger) / (1.0 - 0.45)).clamp(0.0, 1.0);
                let tx = task_x0 + i as f32 * (task_w + task_gap) + 156.0;
                let from = (small.0 + small.2 / 2.0, small.1);
                let to = (tx + 60.0, task_y + 118.0);
                let x = from.0 + (to.0 - from.0) * p;
                let y = from.1 + (to.1 - from.1) * p;
                let arrived = if p > 0.97 { 1.0 } else { 0.0 };
                (x, y, arrived)
            })
            .collect();

        let copy_lines: Vec<_> = tasks.iter().map(|i| {
            let i = *i;
            let tx = task_x0 + i as f32 * (task_w + task_gap) + 216.0;
            fframes::svgr!(<line x1={small.0 + small.2 / 2.0} y1={small.1} x2={tx} y2={task_y + 136.0} stroke={ACCENT} stroke-width={2.0} stroke-dasharray="8 8" opacity={0.35 * s2_op} />)
        }).collect();

        let task_boxes: Vec<_> = tasks.iter().map(|i| {
            let i = *i;
            let x = task_x0 + i as f32 * (task_w + task_gap);
            fframes::svgr!(
                <g opacity={s2_op}>
                    <rect x={x} y={task_y} width={task_w} height={task_h} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                    <text x={x + 24.0} y={task_y + 46.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK}>{format!("Task {}", i + 1)}</text>
                    <text x={x + 24.0} y={task_y + 80.0} font-family={FONT} font-size={20.0} font-weight={WEIGHT} fill={MUTED}>"orders partition"</text>
                    <rect x={x + 24.0} y={task_y + 96.0} width={110.0} height={16.0} rx={8.0} fill={BORDER} />
                    <rect x={x + 156.0} y={task_y + 100.0} width={120.0} height={36.0} rx={10.0} fill={ACCENT_SOFT} stroke={ACCENT} stroke-width={1.5} stroke-dasharray="5 5" />
                </g>
            )
        }).collect();

        let copy_chips: Vec<_> = copies.iter().map(|(x, y, arrived)| {
            fframes::svgr!(
                <g opacity={s2_op}>
                    <rect x={*x - 11.0} y={*y - 11.0} width={22.0} height={22.0} rx={5.0} fill={ACCENT} />
                    <text x={*x} y={*y + 8.0} font-family={FONT} font-size={20.0} font-weight={WEIGHT} fill={ACCENT} text-anchor="middle" opacity={*arrived}>"190 rows"</text>
                </g>
            )
        }).collect();

        // Scene 3 geometry: eight small partitions become three bigger ones.
        let src_w = 170.0;
        let src_gap = 24.0;
        let src_x0 = 196.0;
        let part_src_y = 380.0;
        let part_dst_y = 650.0;
        let partitions: Vec<usize> = (0..8).collect();
        let part_src: Vec<_> = partitions.iter().map(|i| {
            let i = *i;
            let x = src_x0 + i as f32 * (src_w + src_gap);
            let fill = 26.0 + (i as f32 * 13.0) % 34.0;
            fframes::svgr!(
                <g opacity={s3_op}>
                    <rect x={x} y={part_src_y} width={src_w} height={130.0} rx={14.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                    <text x={x + 20.0} y={part_src_y + 40.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={INK}>{format!("p{}", i + 1)}</text>
                    <rect x={x + 20.0} y={part_src_y + 60.0} width={130.0} height={16.0} rx={8.0} fill={BORDER} />
                    <rect x={x + 20.0} y={part_src_y + 60.0} width={(fill).max(0.5)} height={16.0} rx={8.0} fill={ACCENT} />
                    <text x={x + 20.0} y={part_src_y + 108.0} font-family={FONT} font-size={18.0} font-weight={WEIGHT} fill={MUTED}>"12 MB"</text>
                </g>
            )
        }).collect();

        let merge_lines: Vec<_> = partitions.iter().map(|i| {
            let i = *i;
            let target = (i * 3) / 8;
            let sx = src_x0 + i as f32 * (src_w + src_gap) + src_w / 2.0;
            let tx = 196.0 + target as f32 * 504.0 + 220.0;
            let opacity = (merge * std::f32::consts::PI).sin().abs() * 0.45 * s3_op;
            fframes::svgr!(<line x1={sx} y1={part_src_y + 130.0} x2={tx} y2={part_dst_y} stroke={ACCENT} stroke-width={2.0} opacity={opacity} />)
        }).collect();

        let part_dst: Vec<_> = (0..3usize).map(|i| {
            let x = 196.0 + i as f32 * 504.0;
            let p = ((merge - 0.25).max(0.0) / 0.75).clamp(0.0, 1.0);
            fframes::svgr!(
                <g opacity={p * s3_op}>
                    <rect x={x} y={part_dst_y} width={448.0} height={130.0} rx={14.0} fill={PANEL} stroke={SUCCESS} stroke-width={2.5} />
                    <text x={x + 24.0} y={part_dst_y + 42.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={INK}>{format!("partition {}", i + 1)}</text>
                    <rect x={x + 24.0} y={part_dst_y + 62.0} width={340.0} height={16.0} rx={8.0} fill={SUCCESS} opacity={0.85} />
                    <text x={x + 24.0} y={part_dst_y + 110.0} font-family={FONT} font-size={18.0} font-weight={WEIGHT} fill={MUTED}>"about 80 MB"</text>
                </g>
            )
        }).collect();

        let caption = caption_at(t);

        fframes::svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" viewBox={format!("0 0 {WIDTH} {HEIGHT}")} width={WIDTH} height={HEIGHT}>
                <rect width={WIDTH} height={HEIGHT} fill={BG} />
                <g opacity={fade_out}>
                    <text x={150.0 * UNIT} y={150.0 * UNIT} font-family={FONT} font-size={64.0 * UNIT} font-weight={WEIGHT} fill={INK} opacity={title_in}>
                        "Adaptive query execution"
                    </text>
                    <rect x={150.0 * UNIT} y={180.0 * UNIT} width={(120.0 * UNIT * title_in).max(0.5)} height={6.0 * UNIT} rx={3.0 * UNIT} fill={ACCENT} />

                    <g opacity={s1_op}>
                        <line x1={300.0} y1={400.0} x2={300.0} y2={460.0} stroke={BORDER} stroke-width={3.0} />
                        <line x1={710.0} y1={400.0} x2={710.0} y2={460.0} stroke={BORDER} stroke-width={3.0} />
                        <line x1={505.0} y1={536.0} x2={505.0} y2={610.0} stroke={BORDER} stroke-width={3.0} />
                        <line x1={505.0} y1={730.0} x2={505.0} y2={790.0} stroke={BORDER} stroke-width={3.0} />

                        <rect x={orders.0} y={orders.1} width={orders.2} height={orders.3} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <text x={orders.0 + 24.0} y={orders.1 + 50.0} font-family={FONT} font-size={32.0} font-weight={WEIGHT} fill={INK}>"orders"</text>
                        <text x={orders.0 + 24.0} y={orders.1 + 86.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>"big table"</text>

                        <rect x={customers.0} y={customers.1} width={customers.2} height={customers.3} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <text x={customers.0 + 24.0} y={customers.1 + 50.0} font-family={FONT} font-size={32.0} font-weight={WEIGHT} fill={INK}>"customers"</text>
                        <text x={customers.0 + 24.0} y={customers.1 + 86.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>"small table"</text>

                        <rect x={exchange.0} y={exchange.1} width={exchange.2} height={exchange.3} rx={14.0} fill={ACCENT_SOFT} stroke={ACCENT} stroke-width={2.0} />
                        <text x={exchange.0 + exchange.2 / 2.0} y={exchange.1 + 48.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={ACCENT} text-anchor="middle">"Exchange · shuffle both sides"</text>

                        <rect x={join.0} y={join.1} width={join.2} height={join.3} rx={16.0} fill={PANEL} stroke={ACCENT} stroke-width={2.5} />
                        <text x={join.0 + join.2 / 2.0} y={join.1 + 52.0} font-family={FONT} font-size={34.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"Sort-merge join"</text>
                        <text x={join.0 + join.2 / 2.0} y={join.1 + 92.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle">"shuffle · sort · merge"</text>

                        <rect x={output.0} y={output.1} width={output.2} height={output.3} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <text x={output.0 + output.2 / 2.0} y={output.1 + 56.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"Aggregate · write"</text>

                        <rect x={stats.0} y={stats.1} width={stats.2} height={stats.3} rx={20.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <text x={stats.0 + 40.0} y={stats.1 + 66.0} font-family={FONT} font-size={42.0} font-weight={WEIGHT} fill={INK}>"Runtime statistics"</text>
                        <line x1={stats.0 + 40.0} y1={stats.1 + 94.0} x2={stats.0 + 730.0} y2={stats.1 + 94.0} stroke={BORDER} stroke-width={2.0} />

                        <text x={stats.0 + 40.0} y={stats.1 + 170.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK}>"orders"</text>
                        <rect x={stats.0 + 380.0} y={stats.1 + 144.0} width={180.0} height={24.0} rx={12.0} fill={BORDER} opacity={0.5} />
                        <rect x={stats.0 + 380.0} y={stats.1 + 144.0} width={(180.0 * bars).max(0.5)} height={24.0} rx={12.0} fill={ACCENT} />
                        <text x={stats.0 + 730.0} y={stats.1 + 170.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={ACCENT} text-anchor="end">{format!("{:.1}M rows", 48.2 * bars)}</text>

                        <text x={stats.0 + 40.0} y={stats.1 + 270.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK}>"customers"</text>
                        <rect x={stats.0 + 380.0} y={stats.1 + 244.0} width={180.0} height={24.0} rx={12.0} fill={BORDER} opacity={0.5} />
                        <rect x={stats.0 + 380.0} y={stats.1 + 244.0} width={(180.0 * bars * 190.0 / 48_200_000.0).max(2.0)} height={24.0} rx={12.0} fill={SUCCESS} />
                        <text x={stats.0 + 730.0} y={stats.1 + 270.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={SUCCESS} text-anchor="end">{format!("{} rows", (190.0 * bars).round() as i32)}</text>

                        <text x={stats.0 + 40.0} y={stats.1 + 370.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK}>"shuffle partitions"</text>
                        <text x={stats.0 + 730.0} y={stats.1 + 370.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={MUTED} text-anchor="end">"200"</text>

                        <g opacity={note_in}>
                            <rect x={stats.0 + 40.0} y={stats.1 + 420.0} width={690.0} height={150.0} rx={14.0} fill={ACCENT_SOFT} />
                            <text x={stats.0 + 70.0} y={stats.1 + 480.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={ACCENT}>"AQE reads these counts"</text>
                            <text x={stats.0 + 70.0} y={stats.1 + 522.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={ACCENT}>"while the query runs."</text>
                        </g>
                    </g>

                    <g opacity={s2_op}>
                        <text x={150.0} y={266.0} font-family={FONT} font-size={40.0} font-weight={WEIGHT} fill={ACCENT}>"Decision: broadcast join"</text>
                        {copy_lines}
                        {task_boxes}
                        {copy_chips}
                        <rect x={small.0} y={small.1} width={small.2} height={small.3} rx={16.0} fill={ACCENT_SOFT} stroke={ACCENT} stroke-width={2.5} />
                        <text x={small.0 + small.2 / 2.0} y={small.1 + 40.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"customers"</text>
                        <text x={small.0 + small.2 / 2.0} y={small.1 + 72.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle">"190 rows · fits in memory"</text>
                    </g>

                    <g opacity={s3_op}>
                        <text x={150.0} y={266.0} font-family={FONT} font-size={40.0} font-weight={WEIGHT} fill={ACCENT}>"Decision: coalesce partitions"</text>
                        {part_src}
                        {merge_lines}
                        {part_dst}
                        <text x={960.0} y={850.0} font-family={FONT} font-size={34.0} font-weight={WEIGHT} fill={INK} text-anchor="middle" opacity={(merge * s3_op).min(1.0)}>"200 small partitions become 3 bigger ones"</text>
                        <text x={960.0} y={895.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle" opacity={(merge * s3_op).min(1.0)}>"fewer tasks, less scheduling overhead"</text>
                    </g>

                    <g opacity={summary_in}>
                        <text x={960.0} y={480.0} font-family={FONT} font-size={52.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"AQE re-plans while the job runs."</text>
                        <text x={960.0} y={548.0} font-family={FONT} font-size={34.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle">"broadcast joins · coalesced partitions · fewer shuffles"</text>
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
