//! SCD Type 1 vs Type 2: Ada moves London -> Paris. Type 1 overwrites in place
//! (history lost); Type 2 closes one row and inserts a new current row.
//! 48 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct ScdType1Type2Media, "media");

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

const DURATION: f32 = 48.0;

pub struct ScdType1Type2Video<'a> {
    pub media: &'a ScdType1Type2Media,
    pub title: String,
}

impl<'a> ScdType1Type2Video<'a> {
    pub fn new(media: &'a ScdType1Type2Media, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for ScdType1Type2Video<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("ScdType1Type2Video").field("title", &self.title).finish()
    }
}

/// Captions are timed in seconds; the active one is drawn at the bottom.
fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "Ada lives in London from 2024-01-01."),
        (4.5, "On 2024-02-01 she moves to Paris."),
        (9.0, "Type 1 overwrites the old city in place."),
        (15.0, "History is lost: January now looks like Paris."),
        (21.0, "Type 2 keeps history with valid dates."),
        (27.0, "Close row 1: valid_to set, is_current false."),
        (34.0, "Insert row 2: Paris, valid_from 2024-02-01."),
        (40.0, "Each order joins to the city valid on its date."),
        (44.0, "Spark 4.3 Auto CDC: __START_AT / __END_AT."),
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

impl Video for ScdType1Type2Video<'_> {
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
        let source_in = frame.animate(&fframes::timeline!(at 0.4 => 1.4, animate 0.0_f32 => 1.0, spring));
        let panels_in = frame.animate(&fframes::timeline!(at 1.2 => 2.2, animate 0.0_f32 => 1.0, ease));
        let type1_focus = frame.animate(&fframes::timeline!(at 9.0 => 29.0, animate 1.0_f32 => 0.55, Easing::EaseInOut));
        let type2_focus = frame.animate(&fframes::timeline!(at 21.0 => 22.0, animate 0.55_f32 => 1.0, Easing::EaseInOut));
        let spark_in = frame.animate(&fframes::timeline!(at 44.0 => 45.0, animate 0.0_f32 => 1.0, spring));
        let fade_out = frame.animate(&fframes::timeline!(at 47.2 => 47.9, animate 1.0_f32 => 0.0, Easing::EaseIn));

        // Source event: London card -> Paris card, a dot travels at 4.5-8.5s.
        let move_p = smooth(phase(t, 4.5, 8.5));
        let dot_x = lerp(640.0, 1280.0, move_p);
        let dot_op = if t > 4.4 && t < 8.7 { 1.0 } else { 0.0 };
        let paris_src_op = smooth(phase(t, 7.8, 8.6));

        // Type 1: London fades out, Paris overwrites in place at 9-13s.
        let t1_london_out = 1.0 - smooth(phase(t, 9.5, 11.5));
        let t1_paris_in = smooth(phase(t, 10.8, 12.8));
        let t1_stamp = smooth(phase(t, 12.5, 13.5));
        let t1_wrong = smooth(phase(t, 15.5, 16.5));

        // Type 2: row 1 closes at 27-32s, row 2 inserts at 34-38s.
        let t2_close = smooth(phase(t, 27.0, 29.0));
        let t2_row2 = smooth(phase(t, 34.0, 36.0));
        let t2_row2_y = lerp(-46.0, 0.0, t2_row2);
        let type2_op = if t < 21.0 { 1.0 } else { type2_focus };

        // Bottom order results.
        let jan_t1 = smooth(phase(t, 16.0, 17.0));
        let feb_t1 = smooth(phase(t, 17.2, 18.2));
        let jan_t2 = smooth(phase(t, 40.2, 41.2));
        let feb_t2 = smooth(phase(t, 41.4, 42.4));

        let type1_border = if t >= 9.0 && t < 21.0 { ACCENT } else { BORDER };
        let type2_border = if t >= 21.0 { SUCCESS } else { BORDER };

        // Source cards.
        let source_svg = fframes::svgr!(
            <g opacity={source_in}>
                <rect x={250.0} y={262.0} width={390.0} height={84.0} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                <text x={285.0} y={300.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK}>"Ada · London"</text>
                <text x={285.0} y={332.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>"since 2024-01-01"</text>
                <line x1={650.0} y1={304.0} x2={1270.0} y2={304.0} stroke={BORDER} stroke-width={3.0} />
                <text x={960.0} y={286.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={ACCENT} text-anchor="middle">"move 2024-02-01"</text>
                <circle cx={dot_x} cy={304.0} r={11.0} fill={ACCENT} opacity={dot_op} />
                <g opacity={paris_src_op}>
                    <rect x={1280.0} y={262.0} width={390.0} height={84.0} rx={16.0} fill={ACCENT_SOFT} stroke={ACCENT} stroke-width={2.0} />
                    <text x={1315.0} y={300.0} font-family={FONT} font-size={30.0} font-weight={WEIGHT} fill={INK}>"Ada · Paris"</text>
                    <text x={1315.0} y={332.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>"from 2024-02-01"</text>
                </g>
            </g>
        );

        // Type 1 panel (left, x150 w800).
        let type1_svg = fframes::svgr!(
            <g opacity={type1_focus * panels_in}>
                <rect x={150.0} y={372.0} width={800.0} height={330.0} rx={16.0} fill={PANEL} stroke={type1_border} stroke-width={3.0} />
                <circle cx={186.0} cy={408.0} r={10.0} fill={ACCENT} />
                <text x={206.0} y={420.0} font-family={FONT} font-size={36.0} font-weight={WEIGHT} fill={INK}>"Type 1 — overwrite"</text>
                <text x={206.0} y={452.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>"customer_dim · one row, updated in place"</text>
                <rect x={180.0} y={478.0} width={740.0} height={76.0} rx={12.0} fill={ACCENT_SOFT} stroke={BORDER} stroke-width={2.0} />
                <text x={204.0} y={524.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK}>"id 1   Ada"</text>
                <text x={430.0} y={524.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK} opacity={t1_london_out}>"London"</text>
                <text x={430.0} y={524.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={ACCENT} opacity={t1_paris_in}>"Paris"</text>
                <text x={640.0} y={524.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>"2024-01-01"</text>
                <g opacity={t1_stamp}>
                    <rect x={700.0} y={442.0} width={210.0} height={44.0} rx={22.0} fill={ACCENT} />
                    <text x={805.0} y={472.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={PANEL} text-anchor="middle">"OVERWRITE"</text>
                </g>
                <g opacity={t1_wrong}>
                    <text x={206.0} y={600.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={ACCENT}>"London is gone — no history kept"</text>
                    <text x={206.0} y={640.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED}>"Jan order so far: city = Paris (wrong)"</text>
                </g>
            </g>
        );

        // Type 2 panel (right, x990 w780).
        let type2_svg = fframes::svgr!(
            <g opacity={type2_op * panels_in}>
                <rect x={990.0} y={372.0} width={780.0} height={330.0} rx={16.0} fill={PANEL} stroke={type2_border} stroke-width={3.0} />
                <circle cx={1026.0} cy={408.0} r={10.0} fill={SUCCESS} />
                <text x={1046.0} y={420.0} font-family={FONT} font-size={36.0} font-weight={WEIGHT} fill={INK}>"Type 2 — keep history"</text>
                <text x={1046.0} y={452.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>"customer_dim · valid_from / valid_to"</text>
                <rect x={1020.0} y={466.0} width={720.0} height={62.0} rx={12.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} opacity={1.0 - 0.35 * t2_close} />
                <text x={1044.0} y={504.0} font-family={FONT} font-size={25.0} font-weight={WEIGHT} fill={INK}>"1  Ada  London"</text>
                <text x={1290.0} y={504.0} font-family={FONT} font-size={21.0} font-weight={WEIGHT} fill={MUTED}>"from 2024-01-01"</text>
                <g opacity={t2_close}>
                    <rect x={1470.0} y={482.0} width={250.0} height={32.0} rx={16.0} fill={ACCENT_SOFT} />
                    <text x={1595.0} y={504.0} font-family={FONT} font-size={18.0} font-weight={WEIGHT} fill={ACCENT} text-anchor="middle">"to 2024-02-01 · cur=false"</text>
                </g>
                <g opacity={t2_row2} transform={fframes::Transform::translate(0.0, t2_row2_y)}>
                    <rect x={1020.0} y={544.0} width={720.0} height={62.0} rx={12.0} fill={ACCENT_SOFT} stroke={SUCCESS} stroke-width={2.5} />
                    <text x={1044.0} y={582.0} font-family={FONT} font-size={25.0} font-weight={WEIGHT} fill={INK}>"1  Ada  Paris"</text>
                    <text x={1290.0} y={582.0} font-family={FONT} font-size={21.0} font-weight={WEIGHT} fill={MUTED}>"from 2024-02-01"</text>
                    <rect x={1470.0} y={560.0} width={250.0} height={32.0} rx={16.0} fill={PANEL} stroke={SUCCESS} stroke-width={2.0} />
                    <text x={1595.0} y={582.0} font-family={FONT} font-size={18.0} font-weight={WEIGHT} fill={SUCCESS} text-anchor="middle">"to NULL · cur=true"</text>
                </g>
                <g opacity={t2_close}>
                    <text x={1046.0} y={640.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED}>"valid_to = 2024-02-01 · is_current = false"</text>
                </g>
                <g opacity={t2_row2}>
                    <text x={1046.0} y={676.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={SUCCESS}>"valid_from = 2024-02-01 · valid_to = NULL · is_current = true"</text>
                </g>
            </g>
        );

        // Bottom order chips.
        let orders_svg = fframes::svgr!(
            <g>
                <g opacity={jan_t1}>
                    <rect x={150.0} y={722.0} width={380.0} height={56.0} rx={28.0} fill={ACCENT_SOFT} stroke={ACCENT} stroke-width={2.0} />
                    <text x={340.0} y={758.0} font-family={FONT} font-size={23.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"Jan order -> Paris  WRONG"</text>
                </g>
                <g opacity={feb_t1}>
                    <rect x={550.0} y={722.0} width={380.0} height={56.0} rx={28.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                    <text x={740.0} y={758.0} font-family={FONT} font-size={23.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"Feb order -> Paris  ok"</text>
                </g>
                <g opacity={jan_t2}>
                    <rect x={990.0} y={722.0} width={380.0} height={56.0} rx={28.0} fill={PANEL} stroke={SUCCESS} stroke-width={2.5} />
                    <text x={1180.0} y={758.0} font-family={FONT} font-size={23.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"Jan order -> London  OK"</text>
                </g>
                <g opacity={feb_t2}>
                    <rect x={1390.0} y={722.0} width={380.0} height={56.0} rx={28.0} fill={PANEL} stroke={SUCCESS} stroke-width={2.5} />
                    <text x={1580.0} y={758.0} font-family={FONT} font-size={23.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"Feb order -> Paris  OK"</text>
                </g>
                <g opacity={jan_t1}>
                    <text x={150.0} y={818.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED}>"orders"</text>
                    <text x={320.0} y={818.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={INK}>"2024-01-15 · 42"</text>
                    <text x={560.0} y={818.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={INK}>"2024-02-15 · 87"</text>
                </g>
            </g>
        );

        let spark_svg = fframes::svgr!(
            <g opacity={spark_in}>
                <rect x={1090.0} y={104.0} width={680.0} height={62.0} rx={31.0} fill={INK} />
                <text x={1430.0} y={144.0} font-family={FONT} font-size={25.0} font-weight={WEIGHT} fill={PANEL} text-anchor="middle">"Spark 4.3 Auto CDC: __START_AT / __END_AT"</text>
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
                    <text x={150.0} y={228.0} font-family={FONT} font-size={27.0} font-weight={WEIGHT} fill={MUTED} opacity={title_in}>"Ada: London (2024-01-01) -> Paris (2024-02-01)"</text>
                    {spark_svg}
                    {source_svg}
                    {type1_svg}
                    {type2_svg}
                    {orders_svg}
                    <text x={150.0} y={866.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED} opacity={jan_t2}>"customer_dim · join orders on date between valid_from and valid_to"</text>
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
