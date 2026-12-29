import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import type { DailyFlowPoint, DepartmentAnalyticsRow, HourlyFlowPoint } from '../types';

interface AdminChartsPanelProps {
  deptStats: DepartmentAnalyticsRow[];
  hourlyFlow: HourlyFlowPoint[];
  dailyFlow: DailyFlowPoint[];
  flowMode: 'hourly' | 'daily';
  onChangeFlowMode: (mode: 'hourly' | 'daily') => void;
  isDark: boolean;
  cardCls: string;
}

export function AdminChartsPanel({
  deptStats,
  hourlyFlow,
  dailyFlow,
  flowMode,
  onChangeFlowMode,
  isDark,
  cardCls,
}: AdminChartsPanelProps) {
  const chartGridColor = isDark ? '#2B3B52' : '#E2E8F0';
  const chartTickColor = isDark ? '#B7C4D8' : '#475569';
  const tooltipStyle = {
    backgroundColor: isDark ? '#16243A' : '#FFFFFF',
    border: `1px solid ${isDark ? '#2B3B52' : '#E2E8F0'}`,
    borderRadius: '8px',
    color: isDark ? '#F3F6FC' : '#0B1428',
    fontSize: '12px',
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className={`${cardCls} p-6`}>
        <h2 className="font-display text-base font-bold text-[#123B66] dark:text-[#F3F6FC] mb-1">
          Department Distribution
        </h2>
        <p className="text-xs text-[#475569] dark:text-[#9FB0C7] mb-5">
          Active vs completed tokens by department
        </p>
        <div
          className="h-72"
          role="img"
          aria-label={`Bar chart comparing active and completed tokens across ${deptStats.length} departments. Detailed numbers appear in the Department Breakdown table below.`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={deptStats} margin={{ top: 5, right: 10, left: -16, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} />
              <XAxis dataKey="department_code" tick={{ fill: chartTickColor, fontSize: 12 }} />
              <YAxis tick={{ fill: chartTickColor, fontSize: 12 }} allowDecimals={false} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 12, color: chartTickColor }} />
              <Bar dataKey="active_tokens" name="Active" fill="#1769E0" radius={[4, 4, 0, 0]} />
              <Bar dataKey="completed_consultations" name="Completed" fill="#16A36A" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className={`${cardCls} p-6`}>
        <div className="flex items-start justify-between gap-3 mb-5">
          <div>
            <h2 className="font-display text-base font-bold text-[#123B66] dark:text-[#F3F6FC]">
              Patient Flow Trend
            </h2>
            <p className="text-xs text-[#475569] dark:text-[#9FB0C7]">
              Registrations and completed consultations
            </p>
          </div>
          <div
            role="group"
            aria-label="Patient flow time window"
            className="inline-flex p-0.5 bg-slate-100 dark:bg-[#0E192A] rounded-md text-xs"
          >
            <button
              type="button"
              aria-pressed={flowMode === 'hourly'}
              onClick={() => onChangeFlowMode('hourly')}
              className={`px-2.5 py-1 rounded font-medium cursor-pointer ${
                flowMode === 'hourly'
                  ? 'bg-white dark:bg-[#1B2B45] text-[#123B66] dark:text-[#F3F6FC] shadow-xs'
                  : 'text-[#475569] dark:text-[#9FB0C7]'
              }`}
            >
              Hourly
            </button>
            <button
              type="button"
              aria-pressed={flowMode === 'daily'}
              onClick={() => onChangeFlowMode('daily')}
              className={`px-2.5 py-1 rounded font-medium cursor-pointer ${
                flowMode === 'daily'
                  ? 'bg-white dark:bg-[#1B2B45] text-[#123B66] dark:text-[#F3F6FC] shadow-xs'
                  : 'text-[#475569] dark:text-[#9FB0C7]'
              }`}
            >
              Weekly
            </button>
          </div>
        </div>
        <div
          className="h-72"
          role="img"
          aria-label={`${flowMode === 'hourly' ? 'Hourly' : 'Weekly'} line chart showing registrations and completed consultations.`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={
                flowMode === 'hourly'
                  ? hourlyFlow.map((p) => ({
                      label: p.hour,
                      registrations: p.registrations,
                      completed: p.completed,
                    }))
                  : dailyFlow.map((p) => ({
                      label: p.day,
                      registrations: p.registrations,
                      completed: p.completed,
                    }))
              }
              margin={{ top: 5, right: 10, left: -16, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} />
              <XAxis dataKey="label" tick={{ fill: chartTickColor, fontSize: 12 }} />
              <YAxis tick={{ fill: chartTickColor, fontSize: 12 }} />
              <Tooltip contentStyle={tooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 12, color: chartTickColor }} />
              <Line
                type="monotone"
                dataKey="registrations"
                name="Registrations"
                stroke={isDark ? '#60A5FA' : '#123B66'}
                strokeWidth={2}
                dot={{ r: 3 }}
              />
              <Line
                type="monotone"
                dataKey="completed"
                name="Completed"
                stroke="#16A36A"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

export default AdminChartsPanel;
