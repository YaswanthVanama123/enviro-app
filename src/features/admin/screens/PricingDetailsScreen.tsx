import React, {useState, useCallback} from 'react';
import {View, Text, TouchableOpacity, StyleSheet, Alert} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {MainTab} from '../utils/pricing.utils';
import {PricingTabBar} from '../components/pricing-shared/PricingTabBar';
import {PricingTablesSection} from '../components/pricing-tables/PricingTablesSection';
import {ServiceConfigsSection} from '../components/service-configs/ServiceConfigsSection';
import {ServicesReferenceSection} from '../components/service-configs/ServicesReferenceSection';
import {ProductCatalogSection} from '../components/product-catalog/ProductCatalogSection';
import {BackupManagementSection} from '../components/backup/BackupManagementSection';
import {CommissionsSection} from '../components/commissions/CommissionsSection';
import {QuotaSection} from '../components/quota/QuotaSection';
import {RouteStarCustomersSection} from '../components/routestar/RouteStarCustomersSection';
import {BiginAuditSection} from '../components/bigin/BiginAuditSection';
import {BiginCompaniesSection} from '../components/bigin/BiginCompaniesSection';
import {CompanyMappingSection} from '../components/company-mapping/CompanyMappingSection';
import {AccountTypeDetectorSection} from '../components/account-type/AccountTypeDetectorSection';
import {LocationFarSection} from '../components/location-far/LocationFarSection';
import {MyInsideSalesScreen} from '../../inside-sales/screens/MyInsideSalesScreen';
import {pdfApi} from '../../../services/api/endpoints/pdf.api';
import {Colors} from '../../../theme/colors';
import {Spacing, Radius} from '../../../theme/spacing';

// Legacy table-style export is kept in code (not removed) but hidden from the
// UI now that the plain-table "Download Pricing PDF" export is the real format.
const SHOW_LEGACY_PRICING_PDF_BUTTON = false;

export function PricingDetailsScreen() {
  const insets = useSafeAreaInsets();
  const [activeTab, setActiveTab] = useState<MainTab>('pricing');
  const [exporting, setExporting] = useState(false);
  const [exportingNarrative, setExportingNarrative] = useState(false);

  const handleExportPdf = useCallback(async () => {
    setExporting(true);
    try {
      await pdfApi.exportPricingCatalogPdf();
    } catch (err: any) {
      if (err?.code === 'PUPPETEER_BUSY') {
        Alert.alert(
          'Export In Progress',
          'A PDF export is already being generated. Please wait a moment and try again.',
          [{text: 'OK'}],
        );
      } else {
        Alert.alert(
          'Export Failed',
          'Could not generate the pricing catalog PDF. Please try again.',
          [{text: 'OK'}],
        );
      }
    } finally {
      setExporting(false);
    }
  }, []);

  const handleExportPdfNarrative = useCallback(async () => {
    setExportingNarrative(true);
    try {
      await pdfApi.exportPricingCatalogPdfNarrative();
    } catch (err: any) {
      if (err?.code === 'PUPPETEER_BUSY') {
        Alert.alert(
          'Export In Progress',
          'A PDF export is already being generated. Please wait a moment and try again.',
          [{text: 'OK'}],
        );
      } else {
        Alert.alert(
          'Export Failed',
          'Could not generate the pricing PDF. Please try again.',
          [{text: 'OK'}],
        );
      }
    } finally {
      setExportingNarrative(false);
    }
  }, []);

  return (
    <View style={[styles.screen, {paddingTop: insets.top}]}>
      <View style={styles.topBar}>
        <Text style={styles.title}>Pricing</Text>
        <View style={styles.exportBtnRow}>
          {SHOW_LEGACY_PRICING_PDF_BUTTON && (
            <TouchableOpacity
              style={[styles.exportBtn, exporting && {opacity: 0.6}]}
              onPress={handleExportPdf}
              disabled={exporting}
              activeOpacity={0.8}>
              <Ionicons name={exporting ? 'hourglass-outline' : 'download-outline'} size={14} color="#fff" />
              <Text style={styles.exportBtnText}>Export PDF</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[styles.exportBtn, exportingNarrative && {opacity: 0.6}]}
            onPress={handleExportPdfNarrative}
            disabled={exportingNarrative}
            activeOpacity={0.8}>
            <Ionicons name={exportingNarrative ? 'hourglass-outline' : 'download-outline'} size={14} color="#fff" />
            <Text style={styles.exportBtnText}>Download Pricing PDF</Text>
          </TouchableOpacity>
        </View>
      </View>
      <View style={styles.tabBarRow}>
        <PricingTabBar active={activeTab} onSelect={setActiveTab} />
      </View>
      <View style={styles.tabContent}>
        {activeTab === 'pricing'   && <PricingTablesSection />}
        {activeTab === 'services'  && <ServiceConfigsSection />}
        {activeTab === 'catalog'   && <ProductCatalogSection />}
        {activeTab === 'backup'    && <BackupManagementSection />}
        {activeTab === 'reference' && <ServicesReferenceSection />}
        {activeTab === 'commissions' && <CommissionsSection />}
        {activeTab === 'quota' && <QuotaSection />}
        {activeTab === 'customers' && <RouteStarCustomersSection />}
        {activeTab === 'audit' && <BiginAuditSection />}
        {activeTab === 'companies' && <BiginCompaniesSection />}
        {activeTab === 'mapping' && <CompanyMappingSection />}
        {activeTab === 'accountType' && <AccountTypeDetectorSection />}
        {activeTab === 'locationFar' && <LocationFarSection />}
        {activeTab === 'insideSales' && <MyInsideSalesScreen adminMode embedded />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: Colors.background},
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xs,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.textPrimary,
    letterSpacing: -0.5,
  },
  tabBarRow: {
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  exportBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    flexShrink: 0,
  },
  exportBtnText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  tabContent: {flex: 1},
});

