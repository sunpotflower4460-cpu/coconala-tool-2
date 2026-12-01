import { createBrowserRouter, Outlet, RouterProvider, ScrollRestoration } from "react-router-dom";
import { AppLayout } from "@/app/AppLayout";
import { HomePage } from "@/app/HomePage";
import { AboutPage } from "@/features/about/AboutPage";
import { LicensesPage } from "@/features/about/LicensesPage";
import { PrivacyPolicyPage } from "@/features/about/PrivacyPolicyPage";
import { CatalogFormPage } from "@/features/catalog/CatalogFormPage";
import { CatalogListPage } from "@/features/catalog/CatalogListPage";
import { ClientFormPage } from "@/features/clients/ClientFormPage";
import { ClientListPage } from "@/features/clients/ClientListPage";
import { AiSettingsPage } from "@/features/ai-settings/AiSettingsPage";
import { CompanySettingsPage } from "@/features/companies/CompanySettingsPage";
import { DataManagementPage } from "@/features/data-management/DataManagementPage";
import { CsvImportPage } from "@/features/csv-import/CsvImportPage";
import { HelpPage } from "@/features/help/HelpPage";
import { DocumentDetailPage } from "@/features/document-preview/DocumentDetailPage";
import { DocumentPrintPage } from "@/features/document-preview/DocumentPrintPage";
import { DocumentListPage } from "@/features/documents/DocumentListPage";
import { EstimateEditorPage } from "@/features/estimates/EstimateEditorPage";
import { InquiryExtractionPage } from "@/features/inquiries/InquiryExtractionPage";
import { OnboardingWizard } from "@/features/onboarding/OnboardingWizard";
import { PurchasePage } from "@/features/purchase/PurchasePage";
import { VersionInfoPage } from "@/features/version-info/VersionInfoPage";
import { isIos } from "@/infrastructure/ios/ios";
import { RequireDatabase } from "@/infrastructure/database/RequireDatabase";

const router = createBrowserRouter([
  {
    element: (
      <>
        <Outlet />
        <ScrollRestoration />
      </>
    ),
    children: [
      {
        path: "/onboarding",
        element: (
          <RequireDatabase>
            <OnboardingWizard />
          </RequireDatabase>
        ),
      },
      {
        path: "/documents/:id/print",
        element: (
          <RequireDatabase>
            <DocumentPrintPage />
          </RequireDatabase>
        ),
      },
      {
        path: "/",
        element: <AppLayout />,
        children: [
          { index: true, element: <HomePage /> },
          { path: "clients", element: <ClientListPage /> },
          { path: "clients/new", element: <ClientFormPage /> },
          { path: "clients/:id/edit", element: <ClientFormPage /> },
          { path: "catalog", element: <CatalogListPage /> },
          { path: "catalog/new", element: <CatalogFormPage /> },
          { path: "catalog/:id/edit", element: <CatalogFormPage /> },
          {
            path: "estimates",
            element: <DocumentListPage key="estimate" documentType="estimate" allowCreate />,
          },
          { path: "estimates/new", element: <EstimateEditorPage /> },
          { path: "estimates/:id", element: <EstimateEditorPage /> },
          { path: "invoices", element: <DocumentListPage key="invoice" documentType="invoice" /> },
          {
            path: "deliveries",
            element: <DocumentListPage key="delivery_note" documentType="delivery_note" />,
          },
          { path: "receipts", element: <DocumentListPage key="receipt" documentType="receipt" /> },
          { path: "documents/:id", element: <DocumentDetailPage /> },
          { path: "settings/company", element: <CompanySettingsPage /> },
          ...(isIos
            ? [
                { path: "purchase", element: <PurchasePage /> },
                { path: "about", element: <AboutPage /> },
                { path: "privacy", element: <PrivacyPolicyPage /> },
                { path: "licenses", element: <LicensesPage /> },
              ]
            : [
                { path: "inquiries", element: <InquiryExtractionPage /> },
                { path: "settings/ai", element: <AiSettingsPage /> },
                { path: "settings/data", element: <DataManagementPage /> },
                { path: "csv-import", element: <CsvImportPage /> },
                { path: "help", element: <HelpPage /> },
                { path: "version", element: <VersionInfoPage /> },
              ]),
        ],
      },
    ],
  },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
