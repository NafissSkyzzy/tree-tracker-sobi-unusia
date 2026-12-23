import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Card } from '@/components/ui'
import type { AnalyticsSummary } from '@/features/admin/utils/analytics'
import type { TreeSpecies, TreeStatus } from '@/types'

const AXIS_TICK = { fill: '#435e47', fontSize: 12 }
const CATEGORY_TICK = { fill: '#37523b', fontSize: 12 }
const GRID_STROKE = '#c8ddaa'
const CURSOR_FILL = '#edf2e4'
const LABEL_FILL = '#123d1b'

const SPECIES_BAR_COLORS: Record<TreeSpecies, string> = {
  Mahoni: '#164f20',
  Sengon: '#7a4f01',
  Nangka: '#37523b',
}

const STATUS_BAR_COLORS: Record<TreeStatus, string> = {
  verified: '#164f20',
  rejected: '#8c2d19',
  pending: '#7a4f01',
}

const TOOLTIP_STYLE = {
  backgroundColor: '#ffffff',
  border: '1px solid #c8ddaa',
  borderRadius: '0.5rem',
  color: '#123d1b',
  fontSize: '0.75rem',
  boxShadow: 'none',
}

function formatTooltipCount(
  value: number | string | readonly (number | string)[] | undefined,
): string {
  const num = Array.isArray(value) ? Number(value[0]) : Number(value)
  if (!Number.isFinite(num)) return '-'
  return num === 0 ? '0 (tidak ada data)' : `${num} pohon`
}

function formatNonZeroLabel(value: unknown): string {
  const num = Number(value)
  return Number.isFinite(num) && num > 0 ? String(num) : ''
}

function numericDomain(dataMax: number): number {
  return Math.max(1, dataMax)
}

export interface AnalyticsChartsProps {
  summary: AnalyticsSummary
}

export function AnalyticsCharts({ summary }: AnalyticsChartsProps) {
  const speciesData = summary.speciesData.map((item) => ({
    ...item,
    fill: SPECIES_BAR_COLORS[item.species],
  }))

  const statusData = summary.statusData.map((item) => ({
    ...item,
    fill: STATUS_BAR_COLORS[item.status],
  }))

  const studyProgramHeight = Math.max(300, summary.studyProgramData.length * 36)
  const monthlyMinWidth = Math.max(300, summary.monthlyData.length * 52)
  const hasManyMonths = summary.monthlyData.length > 8

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <Card className="min-w-0 space-y-4">
        <h2 className="text-[0.9375rem] font-semibold text-ink">Jenis Pohon</h2>

        <div className="h-[240px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart
              data={speciesData}
              margin={{ top: 20, right: 16, bottom: 4, left: -16 }}
            >
              <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="species"
                tick={CATEGORY_TICK}
                axisLine={{ stroke: GRID_STROKE }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                domain={[0, numericDomain]}
                tick={AXIS_TICK}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: CURSOR_FILL }}
                contentStyle={TOOLTIP_STYLE}
                formatter={(value) => [formatTooltipCount(value), 'Jumlah']}
              />
              <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={64} isAnimationActive={false}>
                <LabelList
                  dataKey="count"
                  position="top"
                  formatter={formatNonZeroLabel}
                  fill={LABEL_FILL}
                  fontSize={12}
                  fontWeight={700}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <ul className="flex flex-wrap gap-x-5 gap-y-2 border-t border-border pt-3 text-xs text-ink-secondary">
          {speciesData.map((item) => (
            <li key={item.species} className="inline-flex items-center gap-1.5 tabular-nums">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: item.fill }}
              />
              <span>{item.species}</span>
              <strong className="font-bold text-ink">{item.count}</strong>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="min-w-0 space-y-4">
        <h2 className="text-[0.9375rem] font-semibold text-ink">Status Dokumentasi</h2>

        <div className="h-[240px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart
              data={statusData}
              margin={{ top: 20, right: 16, bottom: 4, left: -16 }}
            >
              <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={CATEGORY_TICK}
                axisLine={{ stroke: GRID_STROKE }}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                domain={[0, numericDomain]}
                tick={AXIS_TICK}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: CURSOR_FILL }}
                contentStyle={TOOLTIP_STYLE}
                formatter={(value) => [formatTooltipCount(value), 'Jumlah']}
              />
              <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={72} isAnimationActive={false}>
                <LabelList
                  dataKey="count"
                  position="top"
                  formatter={formatNonZeroLabel}
                  fill={LABEL_FILL}
                  fontSize={12}
                  fontWeight={700}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <ul className="flex flex-wrap gap-x-5 gap-y-2 border-t border-border pt-3 text-xs text-ink-secondary">
          {statusData.map((item) => (
            <li key={item.status} className="inline-flex items-center gap-1.5 tabular-nums">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: item.fill }}
              />
              <span>{item.label}</span>
              <strong className="font-bold text-ink">
                {item.count} ({item.sharePercent}%)
              </strong>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="min-w-0 space-y-4 lg:col-span-2">
        <h2 className="text-[0.9375rem] font-semibold text-ink">Penanaman per Bulan</h2>

        <div className="w-full overflow-x-auto">
          <div
            style={hasManyMonths ? { minWidth: monthlyMinWidth } : undefined}
            className="h-[260px] w-full min-w-0"
          >
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={[...summary.monthlyData]}
                margin={{ top: 20, right: 16, bottom: hasManyMonths ? 16 : 4, left: -16 }}
              >
                <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={AXIS_TICK}
                  axisLine={{ stroke: GRID_STROKE }}
                  tickLine={false}
                  interval={hasManyMonths ? 0 : 'preserveStartEnd'}
                  angle={hasManyMonths ? -25 : 0}
                  textAnchor={hasManyMonths ? 'end' : 'middle'}
                  height={hasManyMonths ? 44 : 28}
                />
                <YAxis
                  allowDecimals={false}
                  domain={[0, numericDomain]}
                  tick={AXIS_TICK}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: CURSOR_FILL }}
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(value) => [formatTooltipCount(value), 'Penanaman']}
                />
                <Bar
                  dataKey="count"
                  fill={SPECIES_BAR_COLORS.Mahoni}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={48}
                  isAnimationActive={false}
                >
                  <LabelList
                    dataKey="count"
                    position="top"
                    formatter={formatNonZeroLabel}
                    fill={LABEL_FILL}
                    fontSize={12}
                    fontWeight={700}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </Card>

      <Card className="min-w-0 space-y-4 lg:col-span-2">
        <h2 className="text-[0.9375rem] font-semibold text-ink">Program Studi</h2>

        <div className="w-full overflow-x-auto">
          <div style={{ height: studyProgramHeight }} className="w-full min-w-[300px]">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart
                data={[...summary.studyProgramData]}
                layout="vertical"
                margin={{ top: 4, right: 32, bottom: 4, left: 4 }}
              >
                <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" horizontal={false} />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  domain={[0, numericDomain]}
                  tick={AXIS_TICK}
                  axisLine={{ stroke: GRID_STROKE }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="studyProgram"
                  width={156}
                  tick={CATEGORY_TICK}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: CURSOR_FILL }}
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(value) => [formatTooltipCount(value), 'Jumlah']}
                />
                <Bar
                  dataKey="count"
                  fill={SPECIES_BAR_COLORS.Mahoni}
                  radius={[0, 4, 4, 0]}
                  barSize={18}
                  isAnimationActive={false}
                >
                  <LabelList
                    dataKey="count"
                    position="right"
                    formatter={formatNonZeroLabel}
                    fill={LABEL_FILL}
                    fontSize={12}
                    fontWeight={700}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </Card>
    </div>
  )
}
