//! ETL pipeline: extract from sources, transform, load into Parquet.
//! 48 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct EtlPipelineMedia, "media");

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

pub struct EtlPipelineVideo<'a> {
    pub media: &'a EtlPipelineMedia,
    pub title: String,
}

impl<'a> EtlPipelineVideo<'a> {
    pub fn new(media: &'a EtlPipelineMedia, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for EtlPipelineVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("EtlPipelineVideo").field("title", &self.title).finish()
    }
}

fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "Raw data arrives from many places."),
        (5.0, "Extract: read CSV, JSON and API sources."),
        (12.0, "Transform: clean the rows first."),
        (19.0, "Join them with the customer table."),
        (26.0, "Aggregate to the shape the business needs."),
        (33.0, "Load: write the result as Parquet."),
        (41.0, "Extract, transform, load: a pipeline you can schedule."),
    ];
    let mut current = captions[0].1;
    for (start, text) in captions {
        if seconds >= *start {
            current = text;
        }
    }
    current
}

const EXTRACT: (f32, f32, f32, f32) = (150.0, 300.0, 450.0, 360.0);
const TRANSFORM: (f32, f32, f32, f32) = (660.0, 300.0, 620.0, 360.0);
const LOAD: (f32, f32, f32, f32) = (1340.0, 300.0, 430.0, 360.0);

const LANE_Y: f32 = 780.0;

impl Video for EtlPipelineVideo<'_> {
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

        let panels_in = frame.animate(&fframes::timeline!(at 1.0, animate 0.0_f32 => 1.0, spring));
        let travel = frame.animate(&fframes::timeline!(at 8.0 => 38.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let fill = frame.animate(&fframes::timeline!(at 32.0 => 39.0, animate 0.0_f32 => 1.0, Easing::EaseInOut));
        let content_out = frame.animate(&fframes::timeline!(at 40.0 => 40.8, animate 1.0_f32 => 0.0, Easing::EaseIn));
        let summary_in = frame.animate(&fframes::timeline!(at 40.5, animate 0.0_f32 => 1.0, spring));

        let sources = [
            ("customers.csv", "CSV file", ACCENT),
            ("orders.json", "JSON file", ACCENT),
            ("events API", "HTTP feed", ACCENT),
        ];
        let source_in: Vec<f32> = (0..3)
            .map(|i| frame.animate(&fframes::timeline!(at 4.5 + i as f32 * 1.5, animate 0.0_f32 => 1.0, spring)))
            .collect();

        let steps = [
            ("clean", "drop nulls, trim text"),
            ("join", "customers on customer_id"),
            ("aggregate", "count orders by country"),
        ];
        let step_in: Vec<f32> = (0..3)
            .map(|i| frame.animate(&fframes::timeline!(at 12.5 + i as f32 * 7.0 => 13.5 + i as f32 * 7.0, animate 0.0_f32 => 1.0, ease)))
            .collect();

        // Rows moving left to right through the whole pipeline.
        let chips: Vec<f32> = (0..10)
            .map(|i| ((travel - i as f32 * 0.06) / 0.46).clamp(0.0, 1.0))
            .collect();

        let chip_svg: Vec<_> = chips.iter().enumerate().map(|(i, p)| {
            let x = 190.0 + 1500.0 * p;
            let y = LANE_Y - 8.0 + (i % 2) as f32 * 24.0;
            let color = if x > 1240.0 { SUCCESS } else if x > 640.0 { ACCENT } else { MUTED };
            let opacity = if *p <= 0.001 { 0.0 } else { (1.0 - ((p - 0.94) / 0.06).clamp(0.0, 1.0)) * content_out };
            fframes::svgr!(<rect x={x} y={y} width={44.0} height={16.0} rx={8.0} fill={color} opacity={opacity} />)
        }).collect();

        let source_cards: Vec<_> = sources.iter().enumerate().map(|(i, (name, kind, color))| {
            let y = 420.0 + i as f32 * 70.0;
            fframes::svgr!(
                <g opacity={source_in[i] * content_out}>
                    <rect x={EXTRACT.0 + 40.0} y={y} width={370.0} height={56.0} rx={12.0} fill={ACCENT_SOFT} />
                    <rect x={EXTRACT.0 + 40.0} y={y} width={8.0} height={56.0} rx={4.0} fill={*color} />
                    <text x={EXTRACT.0 + 66.0} y={y + 26.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={INK}>{*name}</text>
                    <text x={EXTRACT.0 + 66.0} y={y + 46.0} font-family={FONT} font-size={18.0} font-weight={WEIGHT} fill={MUTED}>{*kind}</text>
                </g>
            )
        }).collect();

        let step_rows: Vec<_> = steps.iter().enumerate().map(|(i, (name, detail))| {
            let y = 430.0 + i as f32 * 70.0;
            fframes::svgr!(
                <g opacity={step_in[i] * content_out}>
                    <rect x={TRANSFORM.0 + 40.0} y={y} width={540.0} height={56.0} rx={12.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                    <circle cx={TRANSFORM.0 + 74.0} cy={y + 28.0} r={10.0} fill={SUCCESS} />
                    <text x={TRANSFORM.0 + 100.0} y={y + 35.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={INK}>{*name}</text>
                    <text x={TRANSFORM.0 + 250.0} y={y + 35.0} font-family={FONT} font-size={20.0} font-weight={WEIGHT} fill={MUTED}>{*detail}</text>
                </g>
            )
        }).collect();

        let files: Vec<_> = (0..3).map(|i| {
            let p = ((fill - i as f32 * 0.25) / 0.5).clamp(0.0, 1.0);
            let y = 430.0 + i as f32 * 50.0;
            fframes::svgr!(
                <g opacity={p * content_out}>
                    <rect x={LOAD.0 + 40.0} y={y} width={350.0} height={40.0} rx={8.0} fill={SUCCESS_SOFT} stroke={SUCCESS} stroke-width={1.5} />
                    <text x={LOAD.0 + 58.0} y={y + 26.0} font-family={FONT} font-size={20.0} font-weight={WEIGHT} fill={SUCCESS}>{format!("part-0000{}.parquet", i)}</text>
                </g>
            )
        }).collect();

        let stage_color = |active: bool| if active { ACCENT } else { BORDER };
        let extract_active = t > 4.0 && t < 13.0;
        let transform_active = t >= 13.0 && t < 32.0;
        let load_active = t >= 32.0 && t < 40.5;

        let caption = caption_at(t);

        fframes::svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" viewBox={format!("0 0 {WIDTH} {HEIGHT}")} width={WIDTH} height={HEIGHT}>
                <rect width={WIDTH} height={HEIGHT} fill={BG} />
                <g opacity={fade_out}>
                    <text x={150.0 * UNIT} y={150.0 * UNIT} font-family={FONT} font-size={64.0 * UNIT} font-weight={WEIGHT} fill={INK} opacity={title_in}>
                        "ETL pipeline"
                    </text>
                    <rect x={150.0 * UNIT} y={180.0 * UNIT} width={(120.0 * UNIT * title_in).max(0.5)} height={6.0 * UNIT} rx={3.0 * UNIT} fill={ACCENT} />

                    <g opacity={panels_in * content_out}>
                        <rect x={EXTRACT.0} y={EXTRACT.1} width={EXTRACT.2} height={EXTRACT.3} rx={20.0} fill={PANEL} stroke={stage_color(extract_active)} stroke-width={2.5} />
                        <text x={EXTRACT.0 + 40.0} y={EXTRACT.1 + 56.0} font-family={FONT} font-size={40.0} font-weight={WEIGHT} fill={INK}>"Extract"</text>
                        <text x={EXTRACT.0 + 40.0} y={EXTRACT.1 + 90.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>"read raw sources"</text>

                        <rect x={TRANSFORM.0} y={TRANSFORM.1} width={TRANSFORM.2} height={TRANSFORM.3} rx={20.0} fill={PANEL} stroke={stage_color(transform_active)} stroke-width={2.5} />
                        <text x={TRANSFORM.0 + 40.0} y={TRANSFORM.1 + 56.0} font-family={FONT} font-size={40.0} font-weight={WEIGHT} fill={INK}>"Transform"</text>
                        <text x={TRANSFORM.0 + 40.0} y={TRANSFORM.1 + 90.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>"clean, join, aggregate"</text>

                        <rect x={LOAD.0} y={LOAD.1} width={LOAD.2} height={LOAD.3} rx={20.0} fill={PANEL} stroke={stage_color(load_active)} stroke-width={2.5} />
                        <text x={LOAD.0 + 40.0} y={LOAD.1 + 56.0} font-family={FONT} font-size={40.0} font-weight={WEIGHT} fill={INK}>"Load"</text>
                        <text x={LOAD.0 + 40.0} y={LOAD.1 + 90.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>"write Parquet"</text>
                    </g>

                    {source_cards}
                    {step_rows}
                    {files}

                    <g opacity={panels_in * content_out}>
                        <rect x={LOAD.0 + 40.0} y={590.0} width={350.0} height={14.0} rx={7.0} fill={BORDER} opacity={0.5} />
                        <rect x={LOAD.0 + 40.0} y={590.0} width={(350.0 * fill).max(0.5)} height={14.0} rx={7.0} fill={SUCCESS} />
                        <text x={LOAD.0 + 40.0} y={640.0} font-family={FONT} font-size={20.0} font-weight={WEIGHT} fill={MUTED}>{format!("{} MB written", (120.0 * fill).round() as i32)}</text>

                        <line x1={190.0} y1={LANE_Y} x2={1730.0} y2={LANE_Y} stroke={BORDER} stroke-width={4.0} stroke-linecap="round" />
                        <circle cx={190.0} cy={LANE_Y} r={8.0} fill={MUTED} />
                        <circle cx={1730.0} cy={LANE_Y} r={8.0} fill={SUCCESS} />
                    </g>
                    {chip_svg}

                    <g opacity={summary_in}>
                        <text x={960.0} y={470.0} font-family={FONT} font-size={52.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"Extract, transform, load."</text>
                        <text x={960.0} y={540.0} font-family={FONT} font-size={34.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle">"Sources in, clean rows out, Parquet on disk."</text>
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
