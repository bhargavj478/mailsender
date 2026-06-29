import { Switch, Route, Router as WouterRouter, Redirect } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/lib/auth-context";
import { ThemeProvider } from "next-themes";

import { AppLayout } from "@/layouts/AppLayout";
import NotFound from "@/pages/not-found";

import Login from "@/pages/login";
import Register from "@/pages/register";
import ForgotPassword from "@/pages/forgot-password";
import Dashboard from "@/pages/dashboard";
import Campaigns from "@/pages/campaigns/index";
import NewCampaign from "@/pages/campaigns/new";
import CampaignDetail from "@/pages/campaigns/detail";
import CampaignReport from "@/pages/campaigns/report";
import Contacts from "@/pages/contacts/index";
import ContactList from "@/pages/contacts/list";
import Templates from "@/pages/templates/index";
import TemplateEditor from "@/pages/templates/editor";
import EmailAccounts from "@/pages/email-accounts/index";
import NewEmailAccount from "@/pages/email-accounts/new";
import Logs from "@/pages/logs";
import Settings from "@/pages/settings";

const queryClient = new QueryClient();

function ProtectedRoute({ component: Component }: { component: React.ComponentType<any> }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <div className="flex h-screen items-center justify-center">Loading...</div>;
  }

  if (!user) {
    return <Redirect to="/login" />;
  }

  return (
    <AppLayout>
      <Component />
    </AppLayout>
  );
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={() => <Redirect to="/dashboard" />} />
      <Route path="/login" component={Login} />
      <Route path="/register" component={Register} />
      <Route path="/forgot-password" component={ForgotPassword} />
      
      <Route path="/dashboard" component={() => <ProtectedRoute component={Dashboard} />} />
      
      <Route path="/campaigns" component={() => <ProtectedRoute component={Campaigns} />} />
      <Route path="/campaigns/new" component={() => <ProtectedRoute component={NewCampaign} />} />
      <Route path="/campaigns/:id" component={() => <ProtectedRoute component={CampaignDetail} />} />
      <Route path="/campaigns/:id/report" component={() => <ProtectedRoute component={CampaignReport} />} />
      
      <Route path="/contacts" component={() => <ProtectedRoute component={Contacts} />} />
      <Route path="/contacts/:listId" component={() => <ProtectedRoute component={ContactList} />} />
      
      <Route path="/templates" component={() => <ProtectedRoute component={Templates} />} />
      <Route path="/templates/new" component={() => <ProtectedRoute component={TemplateEditor} />} />
      <Route path="/templates/:id/edit" component={() => <ProtectedRoute component={TemplateEditor} />} />
      
      <Route path="/email-accounts" component={() => <ProtectedRoute component={EmailAccounts} />} />
      <Route path="/email-accounts/new" component={() => <ProtectedRoute component={NewEmailAccount} />} />
      
      <Route path="/logs" component={() => <ProtectedRoute component={Logs} />} />
      <Route path="/settings" component={() => <ProtectedRoute component={Settings} />} />
      
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <AuthProvider>
              <Router />
            </AuthProvider>
          </WouterRouter>
          <Toaster position="top-right" />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
