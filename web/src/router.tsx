import type { ComponentType } from 'react'
import { createBrowserRouter, redirect } from 'react-router'
import LandingPage from './pages/LandingPage'
import { AppShell, type RouteHandle } from './components/shell/AppShell'
import { NotFoundPage, RouteError, RouteLoading } from './pages/SystemPages'

const page = (load: () => Promise<{ default: ComponentType }>) => async () => ({ Component: (await load()).default })
const h = (title: string, subtitle?: string): RouteHandle => ({ title, subtitle })

export const router = createBrowserRouter([
  { path: '/', Component: LandingPage, ErrorBoundary: RouteError, HydrateFallback: RouteLoading },
  { path: '/board/:id', lazy: page(() => import('./pages/BoardPage')), ErrorBoundary: RouteError, HydrateFallback: RouteLoading },
  {
    path: '/app/crash/:id/report',
    lazy: page(() => import('./pages/CrashReportPage')),
    ErrorBoundary: RouteError,
    HydrateFallback: RouteLoading,
  },
  {
    path: '/app',
    Component: AppShell,
    ErrorBoundary: RouteError,
    HydrateFallback: RouteLoading,
    children: [
      { index: true, loader: () => redirect('/app/live') },
      {
        path: 'live',
        lazy: page(() => import('./pages/LivePage')),
        handle: h('Live', 'A road camera, what TRAZEAI sees in it, and the LED board beside the road'),
      },
      {
        path: 'violations',
        lazy: page(() => import('./pages/ViolationsPage')),
        handle: h('Violations', 'Review queue: nothing becomes a fine without a person approving it'),
      },
      {
        path: 'crash',
        lazy: page(() => import('./pages/CrashPage')),
        handle: h('Crash alerts', 'Alert, nearest trauma centres, route and report'),
      },
      {
        path: 'pedestrian',
        lazy: page(() => import('./pages/PedestrianPage')),
        handle: h('Pedestrian safety', 'Near-misses and giving way at crossings, for road engineers'),
      },
      {
        path: 'analytics',
        lazy: page(() => import('./pages/AnalyticsPage')),
        handle: h('Analytics', 'Helmet compliance, speeds, peak hours and hotspots'),
      },
      {
        path: 'documents',
        lazy: page(() => import('./pages/DocumentsPage')),
        handle: h('Documents', 'Insurance, registration and fitness, and PUC from the plate'),
      },
      {
        path: 'cameras',
        lazy: page(() => import('./pages/CamerasPage')),
        handle: h('Cameras and calibration', 'Four-point calibration, measuring and zones'),
      },
      {
        path: 'accuracy',
        lazy: page(() => import('./pages/AccuracyPage')),
        handle: h('Accuracy', 'Evaluation plan per module, on public test sets'),
      },
      {
        path: 'about',
        lazy: page(() => import('./pages/AboutPage')),
        handle: h('About', 'Prior work, data credits, cost and privacy'),
      },
      { path: '*', Component: NotFoundPage, handle: h('Page not found') },
    ],
  },
  { path: '*', Component: NotFoundPage },
])
