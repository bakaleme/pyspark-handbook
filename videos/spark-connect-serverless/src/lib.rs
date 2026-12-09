//! Spark Connect & Serverless: thin client, gRPC plans, Arrow results; RDDs classic-only.
//! 46 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct SparkConnectServerlessMedia, "media");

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

const DURATION: f32 = 46.0;

pub struct SparkConnectServerlessVideo<'a> {
    pub media: &'a SparkConnectServerlessMedia,
    pub title: String,
}

impl<'a> SparkConnectServerlessVideo<'a> {
    pub fn new(media: &'a SparkConnectServerlessMedia, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for SparkConnectServerlessVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("SparkConnectServerlessVideo").field("title", &self.title).finish()
    }
}

/// Captions are timed in seconds; the active one is drawn at the bottom.
fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "Two ways to run PySpark: local JVM or remote Spark Connect."),
        (5.5, "Classic PySpark couples Python to a Driver JVM with Py4J."),
        (11.0, "That JVM is heavy, local, and version-coupled to Python."),
        (17.0, "Spark Connect keeps the client thin: no Driver JVM needed."),
        (22.0, "The client sends an unresolved plan over gRPC."),
        (27.0, "Catalyst optimizes it; executors run the tasks."),
        (31.0, "Arrow batches and operation IDs flow back to the client."),
        (36.0, "In Spark 4.3 the operation ID is REST-inspectable."),
        (41.0, "DataFrames and SQL run everywhere; RDDs stay classic-only."),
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

impl Video for SparkConnectServerlessVideo<'_> {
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
        let left_in = frame.animate(&fframes::timeline!(at 0.5 => 1.5, animate 0.0_f32 => 1.0, spring));
        let right_in = frame.animate(&fframes::timeline!(at 17.0 => 18.2, animate 0.0_f32 => 1.0, spring));
        let py4j_in = frame.animate(&fframes::timeline!(at 5.5 => 6.5, animate 0.0_f32 => 1.0, ease));
        let pain_in = frame.animate(&fframes::timeline!(at 11.0 => 12.5, animate 0.0_f32 => 1.0, ease));
        let grpc_in = frame.animate(&fframes::timeline!(at 20.5 => 21.5, animate 0.0_f32 => 1.0, ease));
        let cat_in = frame.animate(&fframes::timeline!(at 24.5 => 25.5, animate 0.0_f32 => 1.0, ease));
        let arrow_in = frame.animate(&fframes::timeline!(at 30.5 => 31.5, animate 0.0_f32 => 1.0, ease));
        let rest_in = frame.animate(&fframes::timeline!(at 35.5 => 36.5, animate 0.0_f32 => 1.0, ease));
        let callout_in = frame.animate(&fframes::timeline!(at 40.5 => 41.5, animate 0.0_f32 => 1.0, spring));
        let fade_out = 1.0_f32;

        // Right-side path points.
        let client_right = (1280.0_f32, 440.0_f32);
        let server_left = (1450.0_f32, 355.0_f32);
        let server_bot = (1595.0_f32, 410.0_f32);
        let catalyst_c = (1595.0_f32, 505.0_f32);
        let exec_c = (1595.0_f32, 655.0_f32);

        // Plan packets: client -> gRPC -> server -> Catalyst -> executors.
        let plan_svg: Vec<_> = (0..3)
            .map(|i| {
                let s = 20.0 + i as f32 * 1.6;
                let pa = smooth(phase(t, s, s + 2.0));
                let pb = smooth(phase(t, s + 2.0, s + 3.2));
                let pc = smooth(phase(t, s + 3.2, s + 4.4));
                let (cx, cy) = if pc > 0.0 {
                    (lerp(catalyst_c.0, exec_c.0, pc), lerp(catalyst_c.1, exec_c.1, pc))
                } else if pb > 0.0 {
                    (lerp(server_bot.0, catalyst_c.0, pb), lerp(server_bot.1, catalyst_c.1, pb))
                } else {
                    (lerp(client_right.0, server_left.0, pa), lerp(client_right.1, server_left.1, pa))
                };
                let op = smooth(phase(t, s, s + 0.4)) * (1.0 - smooth(phase(t, s + 4.4, s + 5.0)));
                fframes::svgr!(
                    <g opacity={op}>
                        <circle cx={cx} cy={cy} r={14.0} fill={ACCENT} />
                    </g>
                )
            })
            .collect();

        // Arrow result packets: executors -> Catalyst -> server -> client (offset return line).
        let arrow_svg: Vec<_> = (0..3)
            .map(|i| {
                let s = 29.5 + i as f32 * 1.5;
                let pa = smooth(phase(t, s, s + 1.3));
                let pb = smooth(phase(t, s + 1.3, s + 2.6));
                let pc = smooth(phase(t, s + 2.6, s + 3.9));
                let ret_client = (1280.0_f32, 472.0_f32);
                let ret_server = (1450.0_f32, 387.0_f32);
                let (actual_cx, actual_cy) = if pc > 0.0 {
                    (lerp(ret_server.0, ret_client.0, pc), lerp(ret_server.1, ret_client.1, pc))
                } else if pb > 0.0 {
                    (lerp(catalyst_c.0, ret_server.0, pb), lerp(catalyst_c.1, ret_server.1, pb))
                } else {
                    (lerp(exec_c.0, catalyst_c.0, pa), lerp(exec_c.1, catalyst_c.1, pa))
                };
                let op = smooth(phase(t, s, s + 0.4)) * (1.0 - smooth(phase(t, s + 3.9, s + 4.5)));
                fframes::svgr!(
                    <g opacity={op}>
                        <circle cx={actual_cx} cy={actual_cy} r={13.0} fill={SUCCESS} />
                    </g>
                )
            })
            .collect();

        // Classic-mode Py4J ping-pong dots between Python and the local Driver JVM.
        let ping_op = smooth(phase(t, 5.5, 6.5)) * (1.0 - 0.55 * smooth(phase(t, 16.0, 18.0)));
        let ping_svg: Vec<_> = (0..3)
            .map(|i| {
                let u = ((t - 5.5) / 2.4 + i as f32 * 0.33).rem_euclid(1.0);
                let tri = if u < 0.5 { u * 2.0 } else { (1.0 - u) * 2.0 };
                let cx = lerp(460.0, 620.0, tri);
                fframes::svgr!(
                    <g opacity={ping_op}>
                        <circle cx={cx} cy={395.0} r={11.0} fill={ACCENT} />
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
                    <text x={150.0} y={230.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={MUTED} opacity={title_in}>
                        "same DataFrames, a very different place for the JVM to live"
                    </text>

                    <line x1={960.0} y1={275.0} x2={960.0} y2={820.0} stroke={BORDER} stroke-width={3.0} stroke-dasharray="8 10" />

                    <g opacity={left_in}>
                        <text x={200.0} y={318.0} font-family={FONT} font-size={38.0} font-weight={WEIGHT} fill={INK}>"Classic PySpark"</text>
                        <text x={200.0} y={352.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED}>"everything on one machine"</text>
                        <rect x={185.0} y={380.0} width={275.0} height={120.0} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <text x={215.0} y={432.0} font-family={FONT} font-size={34.0} font-weight={WEIGHT} fill={INK}>"Python process"</text>
                        <text x={215.0} y={470.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED}>"your script"</text>

                        <rect x={620.0} y={380.0} width={270.0} height={120.0} rx={16.0} fill={ACCENT_SOFT} stroke={ACCENT} stroke-width={3.0} />
                        <text x={650.0} y={432.0} font-family={FONT} font-size={34.0} font-weight={WEIGHT} fill={INK}>"Driver JVM"</text>
                        <text x={650.0} y={470.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED}>"local, heavy"</text>

                        <line x1={460.0} y1={395.0} x2={620.0} y2={395.0} stroke={ACCENT} stroke-width={4.0} opacity={py4j_in} />
                        <text x={540.0} y={368.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={ACCENT} text-anchor="middle" opacity={py4j_in}>"Py4J"</text>
                        {ping_svg}

                        <g opacity={pain_in}>
                            <rect x={185.0} y={560.0} width={340.0} height={64.0} rx={32.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                            <text x={355.0} y={601.0} font-family={FONT} font-size={27.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"heavy local JVM"</text>
                            <rect x={555.0} y={560.0} width={335.0} height={64.0} rx={32.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                            <text x={722.0} y={601.0} font-family={FONT} font-size={27.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"version coupling"</text>
                            <text x={200.0} y={680.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={MUTED}>"Python and Spark versions must match"</text>
                            <text x={200.0} y={718.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={MUTED}>"The driver runs where your code runs."</text>
                            <circle cx={220.0} cy={768.0} r={10.0} fill={ACCENT} />
                            <text x={245.0} y={778.0} font-family={FONT} font-size={25.0} font-weight={WEIGHT} fill={MUTED}>"RDDs available here"</text>
                        </g>
                    </g>

                    <g opacity={right_in}>
                        <text x={1030.0} y={318.0} font-family={FONT} font-size={38.0} font-weight={WEIGHT} fill={INK}>"Spark Connect"</text>
                        <text x={1030.0} y={352.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED}>"Serverless · remote cluster"</text>

                        <line x1={1280.0} y1={440.0} x2={1450.0} y2={355.0} stroke={BORDER} stroke-width={4.0} />
                        <line x1={1280.0} y1={472.0} x2={1450.0} y2={387.0} stroke={SUCCESS} stroke-width={3.0} opacity={arrow_in} />
                        <text x={1365.0} y={382.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={ACCENT} text-anchor="middle" opacity={grpc_in}>"gRPC · plan"</text>

                        <rect x={1010.0} y={380.0} width={270.0} height={120.0} rx={16.0} fill={PANEL} stroke={SUCCESS} stroke-width={3.0} />
                        <text x={1040.0} y={432.0} font-family={FONT} font-size={34.0} font-weight={WEIGHT} fill={INK}>"Thin client"</text>
                        <text x={1040.0} y={470.0} font-family={FONT} font-size={20.0} font-weight={WEIGHT} fill={MUTED}>"Python · IDE · notebook"</text>

                        <rect x={1450.0} y={300.0} width={290.0} height={110.0} rx={16.0} fill={PANEL} stroke={ACCENT} stroke-width={3.0} />
                        <rect x={1450.0} y={300.0} width={290.0} height={110.0} rx={16.0} fill={ACCENT_SOFT} opacity={grpc_in} />
                        <text x={1480.0} y={350.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={INK}>"Spark Connect Server"</text>
                        <text x={1480.0} y={386.0} font-family={FONT} font-size={23.0} font-weight={WEIGHT} fill={MUTED}>"remote Driver JVM"</text>

                        <line x1={1595.0} y1={410.0} x2={1595.0} y2={460.0} stroke={BORDER} stroke-width={4.0} />
                        <line x1={1595.0} y1={550.0} x2={1595.0} y2={600.0} stroke={BORDER} stroke-width={4.0} />

                        <rect x={1450.0} y={460.0} width={290.0} height={90.0} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <rect x={1450.0} y={460.0} width={290.0} height={90.0} rx={16.0} fill={ACCENT_SOFT} opacity={cat_in} />
                        <text x={1480.0} y={508.0} font-family={FONT} font-size={32.0} font-weight={WEIGHT} fill={INK}>"Catalyst"</text>
                        <text x={1480.0} y={540.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>"optimizes the plan"</text>

                        <rect x={1450.0} y={600.0} width={290.0} height={110.0} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <text x={1480.0} y={652.0} font-family={FONT} font-size={34.0} font-weight={WEIGHT} fill={INK}>"Executors"</text>
                        <text x={1480.0} y={688.0} font-family={FONT} font-size={23.0} font-weight={WEIGHT} fill={MUTED}>"run the tasks"</text>

                        <g opacity={arrow_in}>
                            <text x={1330.0} y={512.0} font-family={FONT} font-size={25.0} font-weight={WEIGHT} fill={SUCCESS} text-anchor="middle">"Arrow batches"</text>
                            <text x={1330.0} y={542.0} font-family={FONT} font-size={25.0} font-weight={WEIGHT} fill={SUCCESS} text-anchor="middle">"+ operation IDs"</text>
                        </g>

                        <g opacity={rest_in}>
                            <rect x={1010.0} y={585.0} width={420.0} height={62.0} rx={31.0} fill={PANEL} stroke={SUCCESS} stroke-width={2.0} />
                            <text x={1220.0} y={626.0} font-family={FONT} font-size={25.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"Spark 4.3 · REST-inspectable IDs"</text>
                            <text x={1030.0} y={700.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={MUTED}>"No JVM on your laptop:"</text>
                            <text x={1030.0} y={736.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={MUTED}>"Databricks Serverless runs it for you."</text>
                        </g>

                        {plan_svg}
                        {arrow_svg}
                    </g>

                    <g opacity={callout_in}>
                        <rect x={320.0} y={838.0} width={1280.0} height={72.0} rx={36.0} fill={ACCENT} />
                        <text x={960.0} y={885.0} font-family={FONT} font-size={34.0} font-weight={WEIGHT} fill="#ffffff" text-anchor="middle">"DataFrames & SQL run everywhere · RDDs are classic-only"</text>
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
