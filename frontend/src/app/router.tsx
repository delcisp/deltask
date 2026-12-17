import { lazy, Suspense } from 'react';
import { createBrowserRouter } from 'react-router';
import { FullPageLoader } from '@/components/common/FullPageLoader';
import { GuestRoute, ProtectedRoute } from '@/features/auth/ProtectedRoute';
import { AppShell } from '@/layouts/AppShell';
import { AuthLayout } from '@/layouts/AuthLayout';
import { DashboardPage } from '@/pages/DashboardPage';
import { LoginPage } from '@/pages/LoginPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { RegisterPage } from '@/pages/RegisterPage';

const TasksPage = lazy(() => import('@/pages/TasksPage').then((m) => ({ default: m.TasksPage })));
const KanbanPage = lazy(() =>
  import('@/pages/KanbanPage').then((m) => ({ default: m.KanbanPage })),
);
const CalendarPage = lazy(() =>
  import('@/pages/CalendarPage').then((m) => ({ default: m.CalendarPage })),
);
const HistoryPage = lazy(() =>
  import('@/pages/HistoryPage').then((m) => ({ default: m.HistoryPage })),
);
const AssistantPage = lazy(() =>
  import('@/pages/AssistantPage').then((m) => ({ default: m.AssistantPage })),
);
const SettingsPage = lazy(() =>
  import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);

const lazyPage = (element: React.ReactNode) => (
  <Suspense fallback={<FullPageLoader />}>{element}</Suspense>
);

export const router = createBrowserRouter([
  {
    element: <GuestRoute />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          { path: '/login', element: <LoginPage /> },
          { path: '/register', element: <RegisterPage /> },
        ],
      },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppShell />,
        children: [
          { path: '/', element: <DashboardPage /> },
          { path: '/tasks', element: lazyPage(<TasksPage />) },
          { path: '/kanban', element: lazyPage(<KanbanPage />) },
          { path: '/calendar', element: lazyPage(<CalendarPage />) },
          { path: '/assistant', element: lazyPage(<AssistantPage />) },
          { path: '/assistant/:conversationId', element: lazyPage(<AssistantPage />) },
          { path: '/history', element: lazyPage(<HistoryPage />) },
          { path: '/settings', element: lazyPage(<SettingsPage />) },
        ],
      },
    ],
  },
  // Vitrine do Design System: só existe no build de desenvolvimento.
  ...(import.meta.env.DEV
    ? [
        {
          path: '/dev/design-system',
          lazy: async () => ({
            Component: (await import('@/pages/DesignSystemPage')).DesignSystemPage,
          }),
        },
      ]
    : []),
  { path: '*', element: <NotFoundPage /> },
]);
