//! Managed vs External tables: Unity Catalog ownership decides what DROP TABLE deletes.
//! 46 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct ManagedVsExternalMedia, "media");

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

pub struct ManagedVsExternalVideo<'a> {
    pub media: &'a ManagedVsExternalMedia,
    pub title: String,
}

impl<'a> ManagedVsExternalVideo<'a> {
    pub fn new(media: &'a ManagedVsExternalMedia, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for ManagedVsExternalVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("ManagedVsExternalVideo").field("title", &self.title).finish()
    }
}

/// Captions are timed in seconds; the active one is drawn at the bottom.
fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "Two tables, two owners of the files."),
        (4.0, "Managed: Unity Catalog owns metadata and data."),
        (10.0, "External: the catalog holds a LOCATION pointer."),
        (16.0, "Write rows to both storage boxes."),
        (23.0, "DROP TABLE runs on both sides."),
        (29.0, "Managed: metadata and files are both deleted."),
        (35.0, "External: metadata goes, files stay on disk."),
        (41.0, "Choose external when you must keep the files."),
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

struct FileSpec {
    name: &'static str,
}

const FILES: [FileSpec; 3] = [
    FileSpec { name: "orders-000.parquet" },
    FileSpec { name: "orders-001.parquet" },
    FileSpec { name: "orders-002.parquet" },
];

impl Video for ManagedVsExternalVideo<'_> {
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
        let panels_in = frame.animate(&fframes::timeline!(at 0.5 => 1.5, animate 0.0_f32 => 1.0, spring));
        let managed_focus = smooth(phase(t, 3.5, 4.5)) * (1.0 - smooth(phase(t, 9.5, 10.5)));
        let external_focus = smooth(phase(t, 10.0, 11.0)) * (1.0 - smooth(phase(t, 15.5, 16.5)));
        let drop_in = smooth(phase(t, 23.0, 24.0));
        let managed_die = smooth(phase(t, 29.0, 33.0));
        let external_meta_die = smooth(phase(t, 35.0, 39.0));
        let verdict_in = smooth(phase(t, 41.0, 42.0));
        let fade_out = frame.animate(&fframes::timeline!(at 45.2 => 45.9, animate 1.0_f32 => 0.0, Easing::EaseIn));

        // Write dots travel metadata -> storage between 16s and 23s, staggered per file.
        let write_dots: Vec<_> = FILES.iter().enumerate().map(|(i, _f)| {
            let p = smooth(phase(t, 16.5 + i as f32 * 1.1, 19.5 + i as f32 * 1.1));
            let op = if p > 0.02 && p < 0.98 { 1.0 } else { 0.0 };
            (p, op)
        }).collect();

        // File pills become "written" as their dot lands.
        let written: Vec<f32> = FILES.iter().enumerate().map(|(i, _f)| {
            smooth(phase(t, 19.0 + i as f32 * 1.1, 20.0 + i as f32 * 1.1))
        }).collect();

        // One side panel renderer via collected nodes per side is hard inline, so
        // both sides are spelled out with shared timing values.
        let left_panel_x = 150.0;
        let right_panel_x = 990.0;

        let files_svg: Vec<_> = FILES.iter().enumerate().map(|(i, f)| {
            let w = written[i];
            let fy = 672.0 + i as f32 * 62.0;
            let fx_l = left_panel_x + 36.0;
            let fx_r = right_panel_x + 36.0;
            let fw = 728.0;
            let managed_fill = if managed_die > 0.5 { MUTED } else { PANEL };
            let managed_op = 1.0 - 0.45 * managed_die;
            let managed_strike = managed_die;
            let ext_fill = SUCCESS;
            let _ = ext_fill;
            fframes::svgr!(
                <g opacity={panels_in}>
                    <g opacity={managed_op}>
                        <rect x={fx_l} y={fy} width={fw} height={48.0} rx={10.0} fill={managed_fill} stroke={BORDER} stroke-width={2.0} />
                        <circle cx={fx_l + 28.0} cy={fy + 24.0} r={8.0} fill={ACCENT} opacity={w} />
                        <line x1={fx_l + 14.0} y1={fy + 24.0} x2={fx_l + fw - 14.0} y2={fy + 24.0} stroke={ACCENT} stroke-width={3.0} opacity={managed_strike} />
                    </g>
                    <text x={fx_l + 48.0} y={fy + 33.0} font-family={FONT} font-size={23.0} font-weight={WEIGHT} fill={INK} opacity={1.0 - 0.35 * managed_die}>{f.name}</text>
                    <rect x={fx_r} y={fy} width={fw - 52.0} height={48.0} rx={10.0} fill={PANEL} stroke={SUCCESS} stroke-width={2.5} />
                    <circle cx={fx_r + 28.0} cy={fy + 24.0} r={8.0} fill={SUCCESS} opacity={w} />
                    <text x={fx_r + 48.0} y={fy + 33.0} font-family={FONT} font-size={23.0} font-weight={WEIGHT} fill={INK}>{f.name}</text>
                </g>
            )
        }).collect();

        let dots_svg: Vec<_> = FILES.iter().enumerate().map(|(i, _f)| {
            let (p, op) = write_dots[i];
            let y = lerp(505.0, 665.0, p);
            let lx = left_panel_x + 400.0;
            let rx = right_panel_x + 348.0;
            fframes::svgr!(
                <g opacity={1.0}>
                    <circle cx={lx} cy={y} r={11.0} fill={ACCENT} opacity={op * panels_in} />
                    <circle cx={rx} cy={y} r={11.0} fill={SUCCESS} opacity={op * panels_in} />
                </g>
            )
        }).collect();

        let managed_meta_op = 1.0 - 0.82 * managed_die;
        let external_meta_op = 1.0 - 0.82 * external_meta_die;
        let managed_border = if managed_focus > 0.05 { ACCENT } else { BORDER };
        let external_border = if external_focus > 0.05 { SUCCESS } else { BORDER };

        let drop_y = lerp(300.0, 560.0, smooth(phase(t, 23.0, 28.0)));

        let caption = caption_at(t);

        fframes::svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" viewBox={format!("0 0 {WIDTH} {HEIGHT}")} width={WIDTH} height={HEIGHT}>
                <rect width={WIDTH} height={HEIGHT} fill={BG} />
                <g opacity={fade_out}>
                    <text x={150.0} y={150.0} font-family={FONT} font-size={64.0} font-weight={WEIGHT} fill={INK} opacity={title_in}>{self.title.as_str()}</text>
                    <rect x={150.0} y={180.0} width={(120.0 * title_in).max(0.5)} height={6.0} rx={3.0} fill={ACCENT} />
                    <text x={150.0} y={228.0} font-family={FONT} font-size={27.0} font-weight={WEIGHT} fill={MUTED} opacity={title_in}>"Who owns the files decides what DROP TABLE deletes"</text>

                    <g opacity={panels_in}>
                        <rect x={left_panel_x} y={262.0} width={800.0} height={626.0} rx={16.0} fill={PANEL} stroke={managed_border} stroke-width={3.0} />
                        <rect x={right_panel_x} y={262.0} width={780.0} height={626.0} rx={16.0} fill={PANEL} stroke={external_border} stroke-width={3.0} />
                        <circle cx={left_panel_x + 38.0} cy={304.0} r={11.0} fill={ACCENT} />
                        <text x={left_panel_x + 62.0} y={316.0} font-family={FONT} font-size={40.0} font-weight={WEIGHT} fill={INK}>"Managed Table"</text>
                        <text x={left_panel_x + 36.0} y={352.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED}>"workspace.default.orders"</text>
                        <circle cx={right_panel_x + 38.0} cy={304.0} r={11.0} fill={SUCCESS} />
                        <text x={right_panel_x + 62.0} y={316.0} font-family={FONT} font-size={40.0} font-weight={WEIGHT} fill={INK}>"External Table"</text>
                        <text x={right_panel_x + 36.0} y={352.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED}>"LOCATION /Volumes/data/orders"</text>
                    </g>

                    <g opacity={managed_meta_op * panels_in}>
                        <rect x={left_panel_x + 36.0} y={378.0} width={728.0} height={104.0} rx={14.0} fill={ACCENT_SOFT} stroke={ACCENT} stroke-width={2.0} />
                        <text x={left_panel_x + 62.0} y={418.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK}>"Unity Catalog owns both"</text>
                        <text x={left_panel_x + 62.0} y={452.0} font-family={FONT} font-size={23.0} font-weight={WEIGHT} fill={MUTED}>"metadata + storage files"</text>
                    </g>
                    <g opacity={external_meta_op * panels_in}>
                        <rect x={right_panel_x + 36.0} y={378.0} width={676.0} height={104.0} rx={14.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <text x={right_panel_x + 62.0} y={418.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK}>"Catalog holds a pointer"</text>
                        <text x={right_panel_x + 62.0} y={452.0} font-family={FONT} font-size={23.0} font-weight={WEIGHT} fill={MUTED}>"LOCATION -> your storage"</text>
                    </g>

                    <line x1={left_panel_x + 400.0} y1={488.0} x2={left_panel_x + 400.0} y2={640.0} stroke={BORDER} stroke-width={3.0} opacity={panels_in} />
                    <line x1={right_panel_x + 348.0} y1={488.0} x2={right_panel_x + 348.0} y2={640.0} stroke={BORDER} stroke-width={3.0} opacity={panels_in} />
                    {dots_svg}

                    <g opacity={panels_in}>
                        <text x={left_panel_x + 36.0} y={632.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={MUTED}>"storage files (catalog-owned)"</text>
                        <text x={right_panel_x + 36.0} y={632.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={SUCCESS}>"storage files (you own these)"</text>
                    </g>
                    {files_svg}

                    <g opacity={drop_in}>
                        <line x1={left_panel_x + 40.0} y1={drop_y} x2={left_panel_x + 760.0} y2={drop_y} stroke={ACCENT} stroke-width={4.0} opacity={drop_in * (1.0 - managed_die)} />
                        <line x1={right_panel_x + 40.0} y1={drop_y} x2={right_panel_x + 712.0} y2={drop_y} stroke={ACCENT} stroke-width={4.0} opacity={drop_in * (1.0 - external_meta_die)} />
                        <rect x={1370.0} y={186.0} width={320.0} height={56.0} rx={28.0} fill={INK} />
                        <text x={1530.0} y={222.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={PANEL} text-anchor="middle">"DROP TABLE"</text>
                    </g>

                    <g opacity={managed_die}>
                        <text x={left_panel_x + 36.0} y={512.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={ACCENT}>"deleted: metadata + files"</text>
                    </g>
                    <g opacity={external_meta_die}>
                        <text x={right_panel_x + 36.0} y={522.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={SUCCESS}>"metadata gone — files stay readable"</text>
                    </g>

                    <g opacity={verdict_in}>
                        <text x={left_panel_x + 36.0} y={876.0} font-family={FONT} font-size={23.0} font-weight={WEIGHT} fill={ACCENT}>"DROP TABLE: everything is gone"</text>
                        <text x={right_panel_x + 36.0} y={876.0} font-family={FONT} font-size={23.0} font-weight={WEIGHT} fill={SUCCESS}>"DROP TABLE: files remain on disk"</text>
                    </g>
                </g>

                <g>
                    <rect x={0.0} y={HEIGHT as f32 - 150.0} width={WIDTH} height={150.0} fill={BG} opacity={0.94} />
                    <text x={WIDTH as f32 / 2.0} y={HEIGHT as f32 - 62.0} font-family={FONT} font-size={40.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">{caption}</text>
                </g>
            </svg>
        )
    }
}
