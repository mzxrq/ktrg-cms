// What GET /admin/reports/monthly answers (apps/api/src/reports/report-service.ts).
export interface ReportCount {
  value: string;
  n: number;
}
interface Series {
  name: string;
  views: number;
  byMonth: number[];
}
export interface MonthlyReport {
  month: string;
  months: string[];
  summary: { users: number; visits: { now: number; before: number }; newUsers: { now: number; before: number }; stamps: { now: number; before: number } };
  visitorsByMonth: { month: string; new: number; repeat: number }[];
  devices: ReportCount[];
  os: ReportCount[];
  browsers: ReportCount[];
  regions: { country: string; region: string; views: number }[];
  countries: { country: string; views: number }[];
  cities: { country: string; region: string; city: string; views: number }[];
  pages: Series[];
  courses: Series[];
  spots: Series[];
  ageRanges: ReportCount[];
  genders: ReportCount[];
  signupYears: ReportCount[];
  foundVia: ReportCount[];
}
