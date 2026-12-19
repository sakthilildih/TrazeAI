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
        handle: h('Violations', 'Real pictures of every violation. Click one to test it'),
      },
      {
        path: 'test',
        lazy: page(() => import('./pages/TestPage')),
        handle: h('Test a picture', 'Upload a photo, and our own models say what is wrong in it'),
      },
      {
        path: 'crash',
        lazy: page(() => import('./pages/CrashPage')),
        handle: h('Crash alerts', 'The model finds a crash, and TRAZEAI calls the nearest ambulance by itself'),
      },
      {
        path: 'documents',
        lazy: page(() => import('./pages/DocumentsPage')),
        handle: h('Insurance and FC', 'From a road picture to the number, and from the number to the papers'),
      },
      {
        path: 'architecture',
        lazy: page(() => import('./pages/ArchitecturePage')),
        handle: h('Architecture', 'The technical flow: models, rules and what they give'),
      },
      {
        path: 'hardware',
        lazy: page(() => import('./pages/HardwarePage')),
        handle: h('Hardware', 'What is on the pole, and how it is wired'),
      },
      {
        path: 'accuracy',
        lazy: page(() => import('./pages/AccuracyPage')),
        handle: h('Accuracy', 'What we tested, how often it was right, and where it fails'),
      },
      { path: '*', Component: NotFoundPage, handle: h('Page not found') },
    ],
  },
  { path: '*', Component: NotFoundPage },
])
