import { useEffect, useState } from 'react';
import { Bar } from 'react-chartjs-2';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Tooltip } from 'chart.js';
import { FiTrendingUp } from 'react-icons/fi';
import client from '../../api/client';
import { card, cardTitle, helperText } from '../../styles/ui';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip);

export default function CadreStats() {
  const [data, setData] = useState(null);

  useEffect(() => {
    client.get('/cadre/my-stats').then((r) => setData(r.data));
  }, []);

  if (!data) return <div className={helperText}>Loading…</div>;

  const chartData = {
    labels: data.byGp.map((g) => g.panchayat_name),
    datasets: [
      {
        label: 'Surveys',
        data: data.byGp.map((g) => g.count),
        backgroundColor: '#0d6ea8',
        borderRadius: 4,
      },
    ],
  };

  const chartOptions = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { beginAtZero: true, ticks: { precision: 0 } },
    },
  };

  return (
    <div>
      <div className={card}>
        <div className={cardTitle}><FiTrendingUp /> My Survey Summary</div>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200 p-3">
            <div className="text-2xl font-extrabold text-brand-700">{data.total}</div>
            <div className={helperText}>Total Surveys Submitted</div>
          </div>
          <div className="rounded-xl border border-slate-200 p-3">
            <div className="text-2xl font-extrabold text-brand-700">{data.byGp.length}</div>
            <div className={helperText}>Gram Panchayats Covered</div>
          </div>
        </div>
      </div>

      <div className={card}>
        <div className={cardTitle}>Surveys by Gram Panchayat</div>
        {chartData.labels.length === 0 ? (
          <div className={helperText}>No surveys submitted yet.</div>
        ) : (
          <div style={{ height: Math.max(200, chartData.labels.length * 36) }}>
            <Bar data={chartData} options={chartOptions} />
          </div>
        )}
      </div>
    </div>
  );
}
