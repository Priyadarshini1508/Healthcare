# MediFlow AI — Exploratory Data Analysis (EDA) Report

- **Dataset:** `appointments_dataset.csv`
- **Rows × Columns:** `1500 × 14`
- **Missing Values:** `0`
- **Duplicate Rows:** `0`
- **Overall No-Show Rate:** `22.8%`

## Key Operational Insights
- **Reminder Effect:** Appointments **without** a reminder had a `45.7%` no-show rate vs **`15.5%`** when a reminder was sent.
- **Peak Risk Hour:** Highest no-show rate occurs at `16:00` (`31.7%`); lowest occurs at `10:00` (`12.1%`).
- **Lead Time:** Mean `8.2` days (median `6.0` days, max `45` days).
- **Prior Attendance:** Mean `81.6%`.

## Generated Charts
1. **Bar Chart:** `1_department_bar_chart.png` — Volume & No-Show Rate by Department
2. **Histograms:** `2_feature_histograms.png` — Lead Time & Prior Attendance Distributions
3. **Line Chart:** `3_daily_volume_line_chart.png` — Daily Volume & 7-Day Rolling Average
4. **Correlation Heatmap:** `4_correlation_heatmap.png` — Numeric Feature Correlations

## Descriptive Statistics
```text
       lead_time_days  prior_attendance_rate  hour_of_day  day_of_week  is_weekend  reminder_sent  no_show  daily_volume
count         1500.00                1500.00      1500.00      1500.00     1500.00        1500.00  1500.00       1500.00
mean             8.19                  81.58        13.01         2.95        0.28           0.76     0.23         32.96
std              8.02                  12.91         2.74         2.03        0.45           0.43     0.42          8.84
min              0.00                  30.00         9.00         0.00        0.00           0.00     0.00         12.00
25%              2.00                  72.70        10.00         1.00        0.00           1.00     0.00         25.00
50%              6.00                  82.40        14.00         3.00        0.00           1.00     0.00         36.00
75%             11.00                  91.43        16.00         5.00        1.00           1.00     0.00         39.00
max             45.00                 100.00        17.00         6.00        1.00           1.00     1.00         48.00
```
