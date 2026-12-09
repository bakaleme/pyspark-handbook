//! Row vs Columnar + Delta Lake: same 4-row table, three storage stories.
//! 48 seconds, 1920x1080 @ 30fps, CPU backend, captions burned in.
use fframes::{
    AudioMap, Color, Duration, FFramesContext, Frame, Svgr, Video,
    animation::Easing, include_media_dir,
};

include_media_dir!(pub struct RowVsColumnarDeltaMedia, "media");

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

pub struct RowVsColumnarDeltaVideo<'a> {
    pub media: &'a RowVsColumnarDeltaMedia,
    pub title: String,
}

impl<'a> RowVsColumnarDeltaVideo<'a> {
    pub fn new(media: &'a RowVsColumnarDeltaMedia, title: &str) -> Self {
        Self { media, title: title.to_string() }
    }
}

impl std::fmt::Debug for RowVsColumnarDeltaVideo<'_> {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("RowVsColumnarDeltaVideo").field("title", &self.title).finish()
    }
}

/// Captions are timed in seconds; the active one is drawn at the bottom.
fn caption_at(seconds: f32) -> &'static str {
    let captions: &[(f32, &str)] = &[
        (0.0, "Same table, three ways to store it."),
        (4.5, "Row-based CSV: each row is stored whole."),
        (11.0, "SELECT SUM(amount) scans every byte."),
        (17.0, "Columnar Parquet: each column is a block."),
        (24.0, "Scan only amount; skip the other columns."),
        (31.0, "Bytes read drop sharply."),
        (37.0, "Delta adds _delta_log above Parquet files."),
        (42.0, "Commits point to immutable files: ACID, @v0."),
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

// id, city, amount, status for four rows.
const ROWS: [[&str; 4]; 4] = [
    ["1", "London", "120", "paid"],
    ["2", "Paris", "85", "paid"],
    ["3", "Berlin", "240", "open"],
    ["4", "London", "60", "paid"],
];
const COLS: [&str; 4] = ["id", "city", "amount", "status"];

impl Video for RowVsColumnarDeltaVideo<'_> {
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
        let stage_in = frame.animate(&fframes::timeline!(at 0.4 => 1.4, animate 0.0_f32 => 1.0, spring));
        let gauge_in = frame.animate(&fframes::timeline!(at 10.5 => 11.5, animate 0.0_f32 => 1.0, ease));
        let delta_pill_in = frame.animate(&fframes::timeline!(at 42.0 => 43.0, animate 0.0_f32 => 1.0, spring));
        let fade_out = frame.animate(&fframes::timeline!(at 47.2 => 47.9, animate 1.0_f32 => 0.0, Easing::EaseIn));

        let row_scan = smooth(phase(t, 11.0, 16.5));
        let morph = smooth(phase(t, 17.5, 23.0));
        let col_scan = smooth(phase(t, 24.5, 30.0));
        let bytes_drop = smooth(phase(t, 24.5, 31.0));
        let delta_in = smooth(phase(t, 37.0, 39.0));
        let commit1 = smooth(phase(t, 39.5, 40.5));
        let commit2 = smooth(phase(t, 41.0, 42.0));

        // Table geometry. Row layout: tight grid. Columnar: wide gaps between blocks.
        let cell_w = 205.0;
        let cell_h = 52.0;
        let row_x0 = 505.0;
        let row_gap_x = 12.0;
        let col_x0 = 475.0;
        let col_gap_x = 46.0;
        let table_top_row = 322.0;
        let table_top_delta = 480.0;
        let table_top = lerp(table_top_row, table_top_delta, delta_in);
        let row_step = 64.0;

        let table_w = 4.0 * cell_w + 3.0 * row_gap_x;

        // Column block backgrounds (fade in with morph, amount highlighted later).
        let block_op = morph;
        let amount_block_op = smooth(phase(t, 24.0, 25.0));

        let blocks_svg: Vec<_> = COLS.iter().enumerate().map(|(c, _name)| {
            let bx = col_x0 + c as f32 * (cell_w + col_gap_x) - 10.0;
            let by = table_top - 8.0;
            let muted_block = if c == 2 { 0.0_f32 } else { amount_block_op * 0.55 };
            let fill = if c == 2 { ACCENT_SOFT } else { PANEL };
            let stroke = if c == 2 { ACCENT } else { BORDER };
            fframes::svgr!(
                <g opacity={block_op}>
                    <rect x={bx} y={by} width={cell_w + 20.0} height={4.0 * row_step + 8.0} rx={14.0} fill={fill} stroke={stroke} stroke-width={2.5} opacity={1.0 - muted_block} />
                </g>
            )
        }).collect();

        // Cells: positions lerp from row grid to column blocks, staggered by column.
        let cells_svg: Vec<_> = ROWS.iter().enumerate().flat_map(|(r, row)| {
            row.iter().enumerate().map(move |(c, val)| {
                let local = smooth(phase(t, 17.5 + c as f32 * 0.9, 21.5 + c as f32 * 0.9));
                let rx = row_x0 + c as f32 * (cell_w + row_gap_x);
                let cx = col_x0 + c as f32 * (cell_w + col_gap_x);
                let x = lerp(rx, cx, local);
                let y = table_top + r as f32 * row_step;
                let in_amount = c == 2;
                let is_amount_cell = in_amount;
                let dim = if in_amount { 0.0 } else { amount_block_op * 0.6 };
                let cell_fill = if is_amount_cell && morph > 0.5 { ACCENT_SOFT } else { PANEL };
                let cell_stroke = if is_amount_cell && morph > 0.5 { ACCENT } else { BORDER };
                // Row scan highlight: cells left of the scan beam light up.
                let scan_x = row_x0 + row_scan * table_w;
                let scanned = if cell_x_scanned(x, scan_x) { smooth(phase(t, 11.0, 12.0)) * (1.0 - morph) } else { 0.0 };
                let _ = scanned;
                fframes::svgr!(
                    <g opacity={1.0 - dim}>
                        <rect x={x} y={y} width={cell_w} height={cell_h} rx={10.0} fill={cell_fill} stroke={cell_stroke} stroke-width={2.0} />
                        <text x={x + cell_w / 2.0} y={y + 34.0} font-family={FONT} font-size={25.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">{*val}</text>
                    </g>
                )
            })
        }).collect();

        // Row-scan overlay: translucent sweep across the whole row table.
        let row_scan_w = (table_w * row_scan).max(0.5);
        let row_scan_op = row_scan * (1.0 - morph);
        let row_scan_y = table_top - 6.0;
        let row_scan_h = (4.0 * row_step).max(0.5);

        // Column-scan overlay: only over the amount block, sweeping downward.
        let amount_x = col_x0 + 2.0 * (cell_w + col_gap_x);
        let col_scan_h = ((4.0 * row_step) * col_scan).max(0.5);
        let col_scan_op = col_scan * amount_block_op * (1.0 - delta_in * 0.35);

        // Header labels above the table.
        let headers_svg: Vec<_> = COLS.iter().enumerate().map(|(c, name)| {
            let local = smooth(phase(t, 17.5 + c as f32 * 0.9, 21.5 + c as f32 * 0.9));
            let rx = row_x0 + c as f32 * (cell_w + row_gap_x);
            let cx = col_x0 + c as f32 * (cell_w + col_gap_x);
            let x = lerp(rx, cx, local);
            let is_amount = c == 2;
            let fill = if is_amount { ACCENT } else { MUTED };
            fframes::svgr!(
                <text x={x + cell_w / 2.0} y={table_top - 14.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={fill} text-anchor="middle">{*name}</text>
            )
        }).collect();

        let row_label_op = (1.0 - morph) * smooth(phase(t, 4.0, 5.0));
        let col_label_op = morph * (1.0 - delta_in);
        let sum_op = smooth(phase(t, 12.0, 13.0)) * (1.0 - delta_in);

        // Bytes gauge bars.
        let csv_bar_w = 1150.0;
        let col_bar_w = lerp(csv_bar_w, 287.0, bytes_drop);
        let gauge_op = gauge_in * (1.0 - 0.45 * delta_in);

        // Delta log strip.
        let delta_strip_op = delta_in;
        let delta_y = lerp(340.0, 292.0, delta_in);

        let caption = caption_at(t);

        fframes::svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" viewBox={format!("0 0 {WIDTH} {HEIGHT}")} width={WIDTH} height={HEIGHT}>
                <rect width={WIDTH} height={HEIGHT} fill={BG} />
                <g opacity={fade_out}>
                    <text x={150.0} y={150.0} font-family={FONT} font-size={64.0} font-weight={WEIGHT} fill={INK} opacity={title_in}>{self.title.as_str()}</text>
                    <rect x={150.0} y={180.0} width={(120.0 * title_in).max(0.5)} height={6.0} rx={3.0} fill={ACCENT} />
                    <text x={150.0} y={228.0} font-family={FONT} font-size={27.0} font-weight={WEIGHT} fill={MUTED} opacity={title_in}>"id · city · amount · status — one 4-row table"</text>

                    <g opacity={delta_pill_in}>
                        <rect x={1210.0} y={104.0} width={560.0} height={62.0} rx={31.0} fill={INK} />
                        <text x={1490.0} y={144.0} font-family={FONT} font-size={26.0} font-weight={WEIGHT} fill={PANEL} text-anchor="middle">"ACID writes · time travel @v0"</text>
                    </g>

                    <g opacity={stage_in}>
                        <rect x={150.0} y={256.0} width={1620.0} height={524.0} rx={18.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <text x={180.0} y={292.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={MUTED} opacity={row_label_op}>"CSV — stored row by row"</text>
                        <text x={1740.0} y={292.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={ACCENT} text-anchor="end" opacity={col_label_op}>"Parquet columns"</text>

                        {blocks_svg}
                        {headers_svg}
                        {cells_svg}

                        <rect x={row_x0} y={row_scan_y} width={row_scan_w} height={row_scan_h} rx={10.0} fill={ACCENT} opacity={row_scan_op * 0.16} />
                        <rect x={row_x0 + row_scan_w} y={row_scan_y} width={4.0} height={row_scan_h} fill={ACCENT} opacity={row_scan_op} />
                        <rect x={amount_x - 10.0} y={table_top - 8.0} width={cell_w + 20.0} height={col_scan_h} rx={12.0} fill={ACCENT} opacity={col_scan_op * 0.16} />
                        <line x1={amount_x - 10.0} y1={table_top - 8.0 + col_scan_h} x2={amount_x + cell_w + 10.0} y2={table_top - 8.0 + col_scan_h} stroke={ACCENT} stroke-width={4.0} opacity={col_scan_op} />

                        <g opacity={sum_op}>
                            <rect x={620.0} y={624.0} width={680.0} height={64.0} rx={32.0} fill={INK} />
                            <text x={960.0} y={664.0} font-family={FONT} font-size={25.0} font-weight={WEIGHT} fill={PANEL} text-anchor="middle">"SUM(amount) = 120 + 85 + 240 + 60 = 505"</text>
                        </g>

                        <g opacity={delta_strip_op}>
                            <rect x={190.0} y={delta_y} width={1540.0} height={142.0} rx={16.0} fill={BG} stroke={BORDER} stroke-width={2.0} />
                            <text x={220.0} y={delta_y + 42.0} font-family={FONT} font-size={28.0} font-weight={WEIGHT} fill={INK}>"_delta_log"</text>
                            <text x={220.0} y={delta_y + 74.0} font-family={FONT} font-size={21.0} font-weight={WEIGHT} fill={MUTED}>"JSON commits above files"</text>
                            <g opacity={commit1}>
                                <rect x={640.0} y={delta_y + 24.0} width={300.0} height={52.0} rx={12.0} fill={PANEL} stroke={ACCENT} stroke-width={2.5} />
                                <text x={790.0} y={delta_y + 58.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"000.json · v0"</text>
                            </g>
                            <g opacity={commit2}>
                                <rect x={1000.0} y={delta_y + 24.0} width={300.0} height={52.0} rx={12.0} fill={PANEL} stroke={SUCCESS} stroke-width={2.5} />
                                <text x={1150.0} y={delta_y + 58.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={INK} text-anchor="middle">"001.json · v1"</text>
                            </g>
                            <g opacity={commit1}>
                                <line x1={790.0} y1={delta_y + 76.0} x2={790.0} y2={delta_y + 104.0} stroke={ACCENT} stroke-width={3.0} />
                                <text x={790.0} y={delta_y + 124.0} font-family={FONT} font-size={19.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle">"part-000.parquet"</text>
                            </g>
                            <g opacity={commit2}>
                                <line x1={1150.0} y1={delta_y + 76.0} x2={1150.0} y2={delta_y + 104.0} stroke={SUCCESS} stroke-width={3.0} />
                                <text x={1150.0} y={delta_y + 124.0} font-family={FONT} font-size={19.0} font-weight={WEIGHT} fill={MUTED} text-anchor="middle">"part-001.parquet"</text>
                            </g>
                            <text x={1700.0} y={delta_y + 58.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={SUCCESS} text-anchor="end">"files are immutable"</text>
                            <text x={1700.0} y={delta_y + 112.0} font-family={FONT} font-size={20.0} font-weight={WEIGHT} fill={MUTED} text-anchor="end">"time travel: @v0"</text>
                        </g>
                    </g>

                    <g opacity={gauge_op}>
                        <rect x={150.0} y={800.0} width={1620.0} height={118.0} rx={16.0} fill={PANEL} stroke={BORDER} stroke-width={2.0} />
                        <text x={180.0} y={832.0} font-family={FONT} font-size={24.0} font-weight={WEIGHT} fill={INK}>"SELECT SUM(amount) — bytes read"</text>
                        <text x={180.0} y={862.0} font-family={FONT} font-size={21.0} font-weight={WEIGHT} fill={MUTED}>"CSV rows"</text>
                        <rect x={300.0} y={842.0} width={csv_bar_w} height={20.0} rx={10.0} fill={ACCENT} />
                        <text x={1470.0} y={862.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={INK}>"100%"</text>
                        <text x={180.0} y={896.0} font-family={FONT} font-size={21.0} font-weight={WEIGHT} fill={MUTED}>"Parquet"</text>
                        <rect x={300.0} y={876.0} width={col_bar_w.max(0.5)} height={20.0} rx={10.0} fill={SUCCESS} />
                        <text x={320.0 + col_bar_w} y={896.0} font-family={FONT} font-size={22.0} font-weight={WEIGHT} fill={SUCCESS}>{format!("{}%", (100.0 - 75.0 * bytes_drop) as i32)}</text>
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

fn cell_x_scanned(cell_x: f32, scan_x: f32) -> bool {
    cell_x < scan_x
}

// Keep geometry helpers referenced (table widths used by scan overlays above).
#[allow(dead_code)]
fn _table_widths(row_w: f32, col_w: f32) -> f32 {
    row_w.min(col_w)
}
