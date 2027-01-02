# PulseBI — Offline-First Executive Analytics & Forecasting Dashboard

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-black?style=for-the-badge&logo=vercel)](https://pulsebi-offline-dashboard.vercel.app)
[![Built with React](https://img.shields.io/badge/React-TypeScript-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Bundler-Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)

**PulseBI** is a 100% client-side, offline-first Business Intelligence and statistical forecasting dashboard. Drag and drop Excel or CSV files to instantly generate interactive cross-filtered charts, automated analyst insights, anomaly alerts, and multi-model forecasts—**with zero backend and zero data leaving your browser**.

🔗 **Live Demo:** [https://pulsebi-offline-dashboard.vercel.app](https://pulsebi-offline-dashboard.vercel.app)

---

## ✨ Key Features

- **100% Private & Local:** All parsing, statistical calculations, and rendering happen inside the browser. No server uploads, no tracking, no external API calls.
- **Instant Data Ingestion:** Drag and drop `.csv` or Excel files—or click **Load Sample Business Dataset** to explore immediately.
- **Interactive Cross-Filtering:** Dynamic filter bar with linked charts across **Overview**, **Forecast**, **Insights**, and **Data Table** tabs.
- **Automated Analyst Insights:** Deterministic summary cards highlighting trends, anomalies, and key business drivers.
- **Statistical Forecasting:** Built-in forecasting studio for projecting future trends directly from uploaded time-series data.
- **Smart Column Mapping:** Flexible column mapper modal to adapt custom datasets quickly.
- **CSV Export:** Export filtered views directly from the data table.

---

## 🛠️ Tech Stack

- **Frontend:** React, TypeScript
- **Build Tool:** Vite
- **Visualization:** Apache ECharts (`EChartWrapper`)
- **Deployment:** Vercel

---

## 📂 Project Structure

```text
pulsebi-offline-dashboard/
├── src/
│   ├── components/
│   │   ├── charts/          # Category, Composition, Distribution, Scatter, TimeSeries
│   │   ├── ColumnMapperModal.tsx
│   │   ├── DataTableTab.tsx
│   │   ├── EChartWrapper.tsx
│   │   ├── FilterBar.tsx
│   │   ├── ForecastTab.tsx
│   │   ├── Header.tsx
│   │   ├── InsightsTab.tsx
│   │   ├── KpiRow.tsx
│   │   ├── OverviewTab.tsx
│   │   └── UploadView.tsx
│   ├── data/                # Built-in sample dataset
│   ├── types/               # TypeScript data definitions
│   ├── utils/               # Parsing, filtering, stats, forecasting, insights, CSV export
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## 📸 Screenshots

![Dashboard screenshot 1](Screenshot/Screenshot%202027-01-02%20085909.png)
![Dashboard screenshot 2](Screenshot/Screenshot%202027-01-02%20085940.png)
![Dashboard screenshot 3](Screenshot/Screenshot%202027-01-02%20085956.png)
![Dashboard screenshot 4](Screenshot/Screenshot%202027-01-02%20090026.png)
![Dashboard screenshot 5](Screenshot/Screenshot%202027-01-02%20090042.png)
![Dashboard screenshot 6](Screenshot/Screenshot%202027-01-02%20090121.png)
