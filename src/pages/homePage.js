import { renderSessionsAppointmentActivityCard } from "/ds/src/components/cards/appointmentActivityCard.js";
import { renderSessionsRecentSalesCard } from "/ds/src/components/cards/recentSalesCard.js";
import { renderSessionsTopServicesCard } from "/ds/src/components/cards/topServicesCard.js";
import { renderSessionsUpcomingAppointmentsCard } from "/ds/src/components/cards/upcomingAppointmentsCard.js";
import { setupHomeScroll } from "/src/utils/homeScroll.js";
import { SESSIONS_CHART_COLORS } from "/ds/src/components/patterns/chartColors.js";
import {
  renderMobileMenu,
  renderSessionsLeftRail,
  renderTopNav,
  setupSessionsProfileMenu,
} from "/ds/src/components/navigation/index.js";
import { renderSessionsFooter } from "/ds/src/components/patterns/footer.js";
import { renderLoadingPage, renderPageWrapper } from "/src/components/pageWrapper.js";
import { linkPrimaryNav } from "/src/components/primaryNav.js";
import { loadAccount } from "/src/data/account.js";
import { activateShop, loadSignup } from "/src/data/signup.js";
import { loadAuthSession } from "/src/data/supabaseAuth.js";

const navOptions = {
  href: "/",
  ariaLabel: "Sessions home",
};

const RECENT_SALES_DAILY = [385, 420, 510, 620, 340, 395, 430];
const RECENT_SALES_APPOINTMENTS_DAILY = [210, 245, 315, 380, 185, 220, 235];
const EMPTY_BARS_7 = Array.from({ length: 7 }, () => ({ base: 0, stack: 0 }));

function chartWeekStartDate() {
  const start = new Date();
  start.setDate(start.getDate() - 6);
  const pad = (value) => String(value).padStart(2, "0");
  return `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`;
}

function formatUsd(amount) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: false,
  }).format(amount);
}

const recentSales = {
  title: "Recent Sales",
  period: "Last 7 days",
  totalValue: formatUsd(RECENT_SALES_DAILY.reduce((sum, value) => sum + value, 0)),
  metrics: [
    { label: "Appointments", value: "47" },
    {
      label: "Appointments Value",
      value: formatUsd(
        RECENT_SALES_APPOINTMENTS_DAILY.reduce((sum, value) => sum + value, 0),
      ),
    },
  ],
  chart: {
    columns: 7,
    rows: 4,
    startDate: chartWeekStartDate(),
    variant: "bar",
    yAxisFormat: "currency",
    barColors: {
      base: { color: SESSIONS_CHART_COLORS.sales },
      stack: { color: SESSIONS_CHART_COLORS.appointments },
    },
    bars: RECENT_SALES_DAILY.map((sales, index) => ({
      base: sales,
      stack: RECENT_SALES_APPOINTMENTS_DAILY[index],
    })),
  },
  legend: [
    { label: "Sales", color: SESSIONS_CHART_COLORS.sales },
    { label: "Appointments", color: SESSIONS_CHART_COLORS.appointments },
  ],
};

const upcomingAppointments = {
  title: "Upcoming appointments",
  period: "Last 7 days",
  totalValue: "17",
  totalLabel: "Booked",
  metrics: [
    { label: "Confirmed Appointments", value: "32" },
    { label: "Cancelled Appointments", value: "4" },
  ],
  chart: {
    columns: 7,
    rows: 4,
    max: 20,
    startDate: chartWeekStartDate(),
    variant: "bar",
    barColors: {
      base: { color: SESSIONS_CHART_COLORS.confirmed },
      stack: { color: SESSIONS_CHART_COLORS.cancelled },
    },
    bars: [
      { value: 14 },
      { base: 10, stack: 2 },
      { value: 16.5 },
      { value: 18 },
      { base: 15, stack: 2 },
      { value: 11 },
      { value: 13 },
    ],
  },
  legend: [
    { label: "Confirmed", color: SESSIONS_CHART_COLORS.confirmed },
    { label: "Cancelled", color: SESSIONS_CHART_COLORS.cancelled },
  ],
};

const appointmentActivity = {
  title: "Appointment activity",
  period: "Most recent",
  appointments: [
    ["17", "Dec", "Skin Fade", "BOOKED", "Thu, 17 Dec 2026", "10:15am", "Online Booking", "45min", "Harry"],
    ["17", "Dec", "Taper Fade", "BOOKED", "Thu, 17 Dec 2026", "11:30am", "Online Booking", "45min", "Kale"],
    ["17", "Dec", "Beard Trim", "BOOKED", "Thu, 17 Dec 2026", "1:00pm", "Walk-in", "30min", "Harry"],
    ["17", "Dec", "Buzz Cut", "CANCELLED", "Thu, 17 Dec 2026", "2:15pm", "Online Booking", "30min", "Connor"],
    ["16", "Dec", "Zero Fade", "BOOKED", "Wed, 16 Dec 2026", "9:30am", "Online Booking", "45min", "Kale"],
    ["16", "Dec", "Hot Towel Shave", "BOOKED", "Wed, 16 Dec 2026", "12:00pm", "Walk-in", "30min", "Harry"],
    ["16", "Dec", "Line Up", "CANCELLED", "Wed, 16 Dec 2026", "3:45pm", "Walk-in", "15min", "Connor"],
    ["15", "Dec", "Kids Cut", "BOOKED", "Tue, 15 Dec 2026", "11:00am", "Online Booking", "30min", "Kale"],
    ["15", "Dec", "Colour", "BOOKED", "Tue, 15 Dec 2026", "1:30pm", "Online Booking", "1hr", "Harry"],
    ["14", "Dec", "Design", "BOOKED", "Mon, 14 Dec 2026", "4:00pm", "Walk-in", "30min", "Connor"],
  ].map(([day, month, serviceName, status, dateLabel, startTime, bookingSource, duration, staffMember]) => ({
    day,
    month,
    serviceName,
    status,
    dateLabel,
    startTime,
    bookingSource,
    duration,
    staffMember,
  })),
};

const topServices = {
  title: "Top Services",
  period: "Last 30 days",
  services: [
    ["Skin Fade", 309, 8, "up", 32],
    ["Taper Fade", 276, 5, "up", 28],
    ["Zero Fade", 198, 3, "down", 20],
    ["Beard Trim", 154, 2, "up", 16],
    ["Buzz Cut", 128, 1, "up", 4],
    ["Line Up", 112, 4, "up", 3],
    ["Hot Towel Shave", 98, 2, "down", 3],
    ["Kids Cut", 87, 6, "up", 3],
    ["Design", 76, 1, "up", 2],
    ["Colour", 64, 3, "down", 2],
    ["Wash & Style", 52, 2, "up", 2],
  ].map(([serviceName, bookingCount, changePercent, trend, percentage]) => ({
    serviceName,
    bookingCount,
    changePercent,
    trend,
    percentage,
  })),
};

const liveHomeDashboard = {
  recentSales: {
    title: "Recent Sales",
    period: "Last 7 days",
    totalValue: formatUsd(0),
    metrics: [],
    chart: {
      columns: 7,
      rows: 4,
      startDate: chartWeekStartDate(),
      variant: "bar",
      yAxisFormat: "currency",
      barColors: {
        base: { color: SESSIONS_CHART_COLORS.sales },
        stack: { color: SESSIONS_CHART_COLORS.appointments },
      },
      bars: EMPTY_BARS_7,
    },
    legend: recentSales.legend,
  },
  upcomingAppointments: {
    title: "Upcoming appointments",
    period: "Last 7 days",
    totalValue: "0",
    totalLabel: "Booked",
    metrics: [],
    chart: {
      columns: 7,
      rows: 4,
      max: 20,
      startDate: chartWeekStartDate(),
      variant: "bar",
      barColors: {
        base: { color: SESSIONS_CHART_COLORS.confirmed },
        stack: { color: SESSIONS_CHART_COLORS.cancelled },
      },
      bars: Array.from({ length: 7 }, () => ({ value: 0 })),
    },
    legend: upcomingAppointments.legend,
  },
  appointmentActivity: {
    title: "Appointment activity",
    period: "Most recent",
    appointments: [],
    clientLinkHref: "/clients",
    clientLinkLabel: "client",
  },
  topServices: {
    title: "Top Services",
    period: "Last 30 days",
    services: [],
    serviceLinkHref: "/services",
    serviceLinkLabel: "service",
  },
};

function renderHomeCardStack({
  recentSales: sales,
  upcomingAppointments: upcoming,
  appointmentActivity: activity,
  topServices: services,
}) {
  return `<div class="home-card-stack"><div class="home-card-row">${renderSessionsRecentSalesCard(sales)}${renderSessionsUpcomingAppointmentsCard(upcoming)}</div><div class="home-card-row">${renderSessionsAppointmentActivityCard(activity)}${renderSessionsTopServicesCard(services)}</div></div>`;
}

function demoHost() {
  const host = globalThis.location?.hostname || "";
  return host === "localhost" || host === "127.0.0.1";
}

export function renderHomePage({ signedIn = false } = {}) {
  const main = signedIn && !demoHost()
    ? renderHomeCardStack(liveHomeDashboard)
    : renderHomeCardStack({ recentSales, upcomingAppointments, appointmentActivity, topServices });
  return `
    <div class="home-shell">
      <div id="mobile-nav" class="home-shell__mobile"></div>
      <div id="top-nav" class="home-shell__desktop"></div>
      <div class="home-shell__body">
        <div class="home-shell__rail" id="rail"></div>
        <main class="home-shell__main">
          ${renderPageWrapper({ content: main })}
        </main>
      </div>
      ${renderSessionsFooter()}
    </div>
  `;
}

export async function mountHomePage(root) {
  const draft = loadSignup();
  if (draft?.step === "location" && !loadAccount().businessName) {
    root.innerHTML = renderLoadingPage("dashboard");
    try {
      await activateShop();
    } catch {
      // The local shop is already saved. The remote row can be retried from the done screen.
    }
  }
  root.innerHTML = renderHomePage({ signedIn: loadAuthSession() });
  root.querySelector("#top-nav").innerHTML = renderTopNav(navOptions);
  setupSessionsProfileMenu(root);
  root.querySelector("#rail").innerHTML = renderSessionsLeftRail({
    selected: "home",
  });
  root.querySelector("#mobile-nav").innerHTML = renderMobileMenu(navOptions);
  bindMobileMenu(root);
  setupHomeScroll(root);
  linkPrimaryNav(root);
}

function setMobileMenuOpen(device, open) {
  device.classList.toggle("is-open", open);
  const toggle = device.querySelector("[data-mobile-menu-toggle]");
  if (toggle) {
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute(
      "aria-label",
      open
        ? toggle.dataset.closeLabel || "Close menu"
        : toggle.dataset.menuLabel || "Open menu",
    );
  }
  device
    .querySelector("[data-mobile-menu-panel]")
    ?.setAttribute("aria-hidden", String(!open));
}

function bindMobileMenu(root) {
  root.addEventListener("click", (event) => {
    const toggle = event.target.closest("[data-mobile-menu-toggle]");
    if (toggle) {
      event.preventDefault();
      const device = toggle.closest(".mobile-menu-device");
      if (!device) return;
      setMobileMenuOpen(device, toggle.getAttribute("aria-expanded") !== "true");
      return;
    }

    if (
      event.target.classList?.contains("mobile-menu-device") &&
      event.target.classList.contains("is-open")
    ) {
      setMobileMenuOpen(event.target, false);
    }
  });

  const mobileQuery = window.matchMedia("(max-width: 768px)");
  mobileQuery.addEventListener("change", (event) => {
    if (event.matches) return;
    root.querySelectorAll(".mobile-menu-device.is-open").forEach((device) => {
      setMobileMenuOpen(device, false);
    });
  });
}
