import type { DutyCategory, DutyStatus } from '../types/duty';

export type Language = 'en' | 'ml';

export const LANGUAGE_STORAGE_KEY = 'campus_guard_language_v1';

const CATEGORY_LABELS: Record<Language, Record<DutyCategory, string>> = {
  en: {
    Gate: 'Gate',
    Academic: 'Academic',
    Road: 'Road',
    Parking: 'Parking',
    Grounds: 'Grounds',
    Tech: 'Tech',
    Perimeter: 'Perimeter',
  },
  ml: {
    Gate: 'ഗേറ്റ്',
    Academic: 'അക്കാദമിക്',
    Road: 'റോഡ്',
    Parking: 'പാർക്കിംഗ്',
    Grounds: 'ഗ്രൗണ്ട്',
    Tech: 'ടെക്',
    Perimeter: 'പെരിമീറ്റർ',
  },
};

const STATUS_LABELS: Record<Language, Record<DutyStatus, string>> = {
  en: {
    Active: 'Active',
    Patrol: 'Patrol',
    Standby: 'Standby',
  },
  ml: {
    Active: 'സജീവം',
    Patrol: 'പട്രോൾ',
    Standby: 'സ്റ്റാൻഡ്‌ബൈ',
  },
};

export function translateCategory(category: DutyCategory, lang: Language): string {
  return CATEGORY_LABELS[lang][category] ?? category;
}

export function translateStatus(status: DutyStatus, lang: Language): string {
  return STATUS_LABELS[lang][status] ?? status;
}

export function formatDistanceLabel(meters: number, lang: Language): string {
  if (!Number.isFinite(meters) || meters <= 0) {
    return lang === 'ml' ? '0 മി.' : '0 m';
  }
  if (meters < 1000) {
    const rounded = Math.round(meters);
    return lang === 'ml' ? `${rounded} മി.` : `${rounded} m`;
  }
  const km = meters / 1000;
  const formatted = km >= 10 ? km.toFixed(1) : km.toFixed(2);
  return lang === 'ml' ? `${formatted} കി.മീ.` : `${formatted} km`;
}

export function formatDurationLabel(millis: number, lang: Language): string {
  if (!Number.isFinite(millis) || millis <= 0) {
    return lang === 'ml' ? '0 മിനിറ്റ്' : '0 min';
  }
  const totalMinutes = Math.max(1, Math.round(millis / 60000));
  if (totalMinutes < 60) {
    return lang === 'ml' ? `${totalMinutes} മിനിറ്റ്` : `${totalMinutes} min`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (lang === 'ml') {
    return mins > 0 ? `${hours} മണി ${mins} മി.` : `${hours} മണിക്കൂർ`;
  }
  return mins > 0 ? `${hours} hr ${mins} min` : `${hours} hr`;
}

export const TRANSLATIONS = {
  en: {
    appName: 'AMRITA CAMPUS GUARD',
    languageToggleLabel: 'Language',
    englishLabel: 'English',
    malayalamLabel: 'മലയാളം',

    // Navigation & Header
    navHome: 'Home',
    navCampusMap: 'Campus Map',
    navDutyPoints: (count: number) => `Duty Points (${count})`,
    navPointsShort: (count: number) => `Points (${count})`,
    navGuards: 'Guards',
    navGuardsCount: (count: number) => `Guards (${count})`,
    navGuardsShort: (count: number) => `Guards (${count})`,
    addPoint: 'Add Point',
    primaryNavAria: 'Primary navigation',
    mobileNavAria: 'Mobile bottom navigation',

    // Quota banner
    quotaPrefix: 'Google Maps Platform quota reached. If you are the app owner, visit',
    quotaLink: 'maps developer site',
    quotaSuffix: 'for instructions to update your account.',

    // Home Screen
    heroSubtitle:
      'Campus security duty management with an interactive OpenStreetMap road map, numbered guard posts, and fast location lookup.',
    openCampusMap: 'Open Campus Map',
    quickSearchPlaceholder:
      'Search any duty location by name or number (e.g. Main Gate, 5)...',
    quickSearchAria: 'Quick search duty locations',
    findButton: 'Find',

    capacityTitle: 'Duty Network Capacity',
    capacitySubtitle:
      'Ready to scale from 8 sample checkpoints up to 76 campus duty points',
    activePosts: (count: number) => `${count} Active Posts`,
    patrolRoutes: (count: number) => `${count} Patrol Routes`,
    standbyCount: (count: number) => `${count} Standby`,
    gpsAvailableRatio: (gps: number, total: number) => `${gps}/${total} GPS Available`,
    slotsAvailable: (slots: number) => `${slots} slots available`,

    // Supervisory Team
    supervisoryTeamTitle: 'SUPERVISORY TEAM',
    supervisoryTeamSubtitle: 'Campus Security Administration & Operations',
    supervisorLabel: 'Supervisor',
    supervisorName: 'Mr. Satheesh P',
    supervisorRoleDescription: 'Campus Security In-Charge',
    supervisorActiveDuty: 'Active Duty',
    assistantSupervisorsTitle: 'Assistant Supervisors',
    assistantSupervisorLabel: 'Assistant Supervisor',
    assistantSupervisor1: 'Kishor K Nair',
    assistantSupervisor2: 'Manoj R',
    assistantSupervisor3: 'Sabeesh C',
    mainGateLabel: 'MAIN GATE',
    mainGateTag: '24/7 Security Gate',
    mainGateContactLabel: 'Mobile: 8589057267',
    mainGatePhoneNumber: '8589057267',
    callMainGateButton: 'Call Main Gate',

    quickActionsTitle: 'Quick Actions',
    addDutyPoint: 'Add Duty Point',
    manageAllPoints: 'Manage All Points',

    // Backup & Restore
    backupTitle: 'Backup & Restore',
    backupSubtitle:
      'Download a complete JSON backup of all duty points or restore from a saved file.',
    exportBackup: 'Export Backup',
    importRestoreBackup: 'Import / Restore Backup',
    selectBackupFileAria: 'Select JSON backup file to restore',
    dismissMessageAria: 'Dismiss message',
    backupExportSuccess: (count: number, filename: string) =>
      `Backup exported: ${count} duty ${count === 1 ? 'point' : 'points'} saved to ${filename}.`,
    backupExportError: 'Could not generate backup file. Please try again.',
    backupReadError:
      'Failed to read the selected file. Please choose a valid JSON backup.',
    restoreSuccess: (count: number, filename: string, safetyFilename: string) =>
      `Restored ${count} duty ${count === 1 ? 'point' : 'points'} from ${filename}. Automatic backup of previous data downloaded (${safetyFilename}).`,
    restoreError:
      'Restore failed while saving backup data. Existing data was kept unchanged.',
    restoreDialogTitle: 'Replace Current Duty Points?',
    cancelRestoreAria: 'Cancel restore',
    restoreDialogSummaryPrefix: 'Backup contains',
    restoreDialogPointsLabel: (count: number) =>
      `duty ${count === 1 ? 'point' : 'points'}`,
    restoreDialogGuardsLabel: (count: number) =>
      `and ${count} security guard${count === 1 ? '' : 's'}`,
    restoreDialogCurrentlySaved: (count: number) => `(currently ${count} saved).`,
    restoreDialogSafetyNote:
      'A backup of your current duty points will automatically be downloaded before restoring.',
    cancel: 'Cancel',
    backupCurrentAndRestore: 'Backup Current & Restore',

    // Campus Duty Locations grid
    campusDutyLocations: 'Campus Duty Locations',
    campusDutyLocationsSubtitle:
      'Tap any checkpoint to view Day & Night duty details',
    viewFullList: 'View full list',
    showAllLocations: (count: number) => `Show all ${count} locations`,
    showAllPoints: 'Show All Points',
    gpsAvailable: 'GPS Available',
    gpsPending: 'GPS Pending',

    // Sample Reset Footer
    sampleDatasetFooter:
      'Sample dataset initialized with 8 primary campus security posts.',
    resetSamplePoints: 'Reset to 8 Sample Points',
    restoreDefaultConfirmText: 'Restore default 8 locations?',
    confirmReset: 'Confirm Reset',

    // Duty Points List
    dutyPointsTitle: 'Duty Points',
    locationsConfigured: (count: number, max: number) =>
      `${count} of ${max} locations configured`,
    listSearchPlaceholder: 'Search by location name, #, or zone...',
    listSearchAria: 'Search duty points list',
    clearSearchAria: 'Clear search',
    allCategories: (count: number) => `All (${count})`,
    noLocationsFound: 'No duty locations found',
    noLocationsHint: 'Try a different search term or reset your active filter.',
    clearSearchAndFilters: 'Clear Search & Filters',
    editDutyPointTitle: 'Edit duty point',
    editPointAria: (name: string) => `Edit ${name}`,

    // Duty Point Details View
    back: 'Back',
    editPoint: 'Edit Point',
    edit: 'Edit',
    dutyPointBadge: (num: number) => `Duty Point #${num}`,
    dutyShiftSelectionAria: 'Duty Shift Selection',
    dayDutyTitle: 'DAY DUTY',
    dayDutyShowing: 'Showing Day instructions',
    dayDutyTapHint: 'Tap to view Day instructions',
    nightDutyTitle: 'NIGHT DUTY',
    nightDutyShowing: 'Showing Night instructions',
    nightDutyTapHint: 'Tap to view Night instructions',
    dayInstructionsHeading: 'Day Duty Instructions',
    nightInstructionsHeading: 'Night Duty Instructions',
    fallbackInstructionsHint: (isDay: boolean) =>
      `Showing saved general post instructions. Tap Edit to add separate ${
        isDay ? 'Day Duty' : 'Night Duty'
      } instructions.`,
    noInstructionsMessage: (isDay: boolean, num: number, name: string) =>
      `No ${
        isDay ? 'Day Duty' : 'Night Duty'
      } instructions recorded for #${num} ${name} yet.`,
    addShiftInstructionsButton: (isDay: boolean) =>
      `+ Add ${isDay ? 'Day Duty' : 'Night Duty'} Instructions`,
    showInMap: 'SHOW IN MAP',

    // Duty Point Modal
    modalEditTitle: (num: number) => `Edit Duty Point #${num}`,
    modalAddTitle: 'Add Duty Point',
    closeModalAria: 'Close modal',
    postNumberLabel: 'Post #',
    locationNameLabel: 'Location Name',
    locationNamePlaceholder: 'e.g. Main Gate, Hostel Block A',
    zoneTypeLabel: 'Zone Type',
    dutyStatusLabel: 'Duty Status',
    shiftScheduleLabel: 'Shift Schedule',
    shiftSchedulePlaceholder: 'e.g. 24/7 Post, Day Shift, Night Watch',
    markerColorLabel: 'Marker Color',
    selectColorAria: (label: string) => `Select ${label} color`,
    gpsCoordinatesLabel: 'GPS Coordinates',
    clear: 'Clear',
    pickOnMap: 'Pick on Map',
    gettingGpsLocation: 'Getting GPS Location...',
    getCurrentGpsLocation: 'Get Current GPS Location',
    gpsCaptureSuccess: (accuracy: number) =>
      `GPS location captured (±${accuracy}m accuracy). Save changes to store it.`,
    latitudeLabel: 'Latitude',
    longitudeLabel: 'Longitude',
    notSetPlaceholder: 'Not set',
    generalDutyNotesLabel: 'General Duty Notes',
    generalDutyNotesPlaceholder:
      'General checkpoint overview or shared post instructions...',
    dayInstructionsLabel: 'Day Duty Instructions',
    dayInstructionsPlaceholder:
      'Daytime post duties, entry checks, visitor protocols...',
    nightInstructionsLabel: 'Night Duty Instructions',
    nightInstructionsPlaceholder:
      'Night patrol rounds, lockup checks, lighting & perimeter watch...',
    deletePoint: 'Delete Point',
    confirmDelete: 'Confirm Delete',
    saveChanges: 'Save Changes',
    coordPairError: 'Enter both Latitude and Longitude, or leave both blank.',
    latRangeError: 'Latitude must be a valid number between -90 and 90.',
    lngRangeError: 'Longitude must be a valid number between -180 and 180.',

    // Map & Live Navigation
    mapSearchPlaceholder: 'Search duty point or #...',
    mapSearchAria: 'Search duty locations on map',
    clearMapSearchAria: 'Clear map search',
    noMapMatches: (query: string) => `No duty points match "${query}"`,
    labelsButton: 'Labels',
    hideMarkerNamesTitle: 'Hide marker names',
    showAllMarkerNamesTitle: 'Show all marker names',
    pickGpsTitle: (label: string) => `Tap road map to set GPS for ${label}`,
    pickGpsSubtitle:
      'Drag to pan · Pinch or use + / - to zoom to the exact gate or post',
    dutyPointDefaultLabel: 'Duty Point',
    pendingGpsBanner: (count: number) =>
      `${count} ${count === 1 ? 'post' : 'posts'} pending GPS coordinates`,
    hide: 'Hide',
    assign: 'Assign',
    locatingGps: 'Locating GPS...',
    gpsLiveStatus: (accuracy: number) => `GPS Live · ±${accuracy}m`,
    routeButton: 'Route',
    centerButton: 'Center',
    retryGps: 'Retry GPS',
    routeFromLiveGps: 'Route from Live GPS',
    closeRouteNavAria: 'Close route navigation',
    selectDestinationAria: 'Select destination duty point',
    showRoute: 'Show Route',
    hideRoute: 'Hide Route',
    walking: 'Walking',
    driving: 'Driving',
    walkShort: 'Walk',
    driveShort: 'Drive',
    calculatingRoute: (mode: 'WALKING' | 'DRIVING') =>
      `Calculating ${mode === 'WALKING' ? 'walking' : 'driving'} route...`,
    waitingForLiveGps: 'Waiting for your live GPS location...',
    autoUpdatesOnMovement: 'Auto-updates on movement',
    dismissLocationNoticeAria: 'Dismiss location notice',

    // Map InfoWindows
    shiftLabel: 'Shift:',
    yourLiveLocation: 'Your Live Location',
    yourCurrentGpsTitle: (accuracy: number) =>
      `Your Current GPS Location (±${accuracy}m)`,
    yourCurrentGpsAria: 'Your current live GPS location',
    latShort: 'Lat',
    lngShort: 'Lng',
    gpsAccuracyLiveText: (accuracy: number) =>
      `GPS Accuracy: ±${accuracy}m · Live tracking active`,
    currentSavedGpsPin: 'Current GPS',
    currentSavedCoordsTitle: 'Current saved coordinates',

    // Map Selected Point Card
    closeLocationDetailsAria: 'Close location details',
    noGpsSavedYet: 'No GPS coordinates saved yet',
    goToLocation: 'GO TO LOCATION',
    startNavigation: 'Start Navigation',
    previousDutyPointAria: 'Previous duty point',
    nextDutyPointAria: 'Next duty point',
    focusDutyPointAria: 'Focus duty point on map',
    focusTitle: 'Focus',
    setGps: 'Set GPS',

    // Map Right Controls
    myLocation: 'My Location',
    recenter: 'Recenter',
    recenterNavAria: 'Recenter navigation on my location',
    centerMyLocAria: 'Center map on my current location',
    zoomInAria: 'Zoom in map',
    zoomInTitle: 'Zoom in',
    zoomOutAria: 'Zoom out map',
    zoomOutTitle: 'Zoom out',
    fitRouteAria: 'Fit entire route in map view',
    fitRouteTitle: 'Overview route',
    fitDutyPointsAria: 'Fit duty points in map view',
    fitDutyPointsTitle: 'Fit mapped duty points',

    // Live Navigation Header & Bottom Card
    destinationReached: 'Destination Reached',
    arrivedMessage: (num: number, name: string) =>
      `You have arrived at #${num} ${name}`,
    recalculatingRoute: 'Recalculating Route...',
    mapPausedRecenter: 'Map Paused · Tap Recenter',
    liveNavModeLabel: (mode: 'WALKING' | 'DRIVING', headingUp: boolean) =>
      `Live ${mode === 'WALKING' ? 'Walking' : 'Driving'}${
        headingUp ? ' · Heading Up' : ''
      }`,
    northUpAria: 'Switch map to North-Up orientation',
    headingUpAria: 'Enable heading-based map rotation',
    headingUpOnTitle: 'Heading-Up Rotation On',
    northUpModeTitle: 'North-Up Mode',
    centerNavCameraAria: 'Center navigation camera on live position',
    centerOnMeTitle: 'Center on me',
    etaLabel: (clock: string) => `ETA ${clock}`,
    updatingRouteDot: '· Updating route...',
    preparingNavigation: 'Preparing navigation...',
    weakGpsWarning: (accuracy: number) =>
      `Weak GPS signal (±${accuracy}m) — keeping route steady until accuracy improves.`,
    exitNavigation: 'Exit Navigation',

    // GPS Signal Badges
    gpsLostLabel: 'GPS Lost',
    acquiringGpsLabel: 'Acquiring GPS',
    gpsStrongLabel: (accuracy: number) => `Strong · ±${accuracy}m`,
    gpsGoodLabel: (accuracy: number) => `Good · ±${accuracy}m`,
    gpsWeakLabel: (accuracy: number) => `Weak · ±${accuracy}m`,

    // Dynamic Map / Route / Geolocation Errors
    routeGpsUnavailable:
      'Your live GPS location is unavailable. Enable Location access and tap My Location.',
    routePointGpsPending: (num: number, name: string) =>
      `#${num} ${name} has GPS Pending. Tap Set GPS or Edit to save coordinates first.`,
    routeInvalidDest: 'Please select a valid duty point destination.',
    routeNotFound:
      'No route found between your current location and this duty point.',
    routeQuotaError:
      'Routing service is busy right now. Please wait a moment and try again.',
    routeZeroResults:
      'No route could be found for this travel mode. Try switching between Walking and Driving.',
    routeGenericError:
      'Route calculation is unavailable right now. Verify your internet connection and try again.',

    // Map Load States
    mapsKeyMissingTitle: 'OpenStreetMap Service Notice',
    mapsKeyMissingPrefix: 'Map tiles load directly from',
    mapsKeyMissingSuffix:
      'without requiring an API key. Your duty points and backup tools remain available.',
    mapsLoadErrorTitle: 'Unable to Load Map Tiles',
    mapsLoadErrorBody:
      'Please verify your network connection and reload the page.',

    // PWA Install & Offline
    installAppTitle: 'Install AMRITA CAMPUS GUARD',
    installAppSubtitle:
      'Add ACG to your home screen for fast full-screen launch and offline duty access.',
    installAppButton: 'Install App',
    installingAppButton: 'Installing...',
    installAppSuccess:
      'AMRITA CAMPUS GUARD has been installed. You can now launch ACG directly from your home screen.',
    installAndroidTitle: 'Install ACG on Android Chrome',
    installAndroidStep1: 'Tap the Chrome menu icon at the top right of the browser',
    installAndroidStep2: 'Select "Install app" or "Add to Home screen".',
    installAndroidStep3: 'Confirm by tapping "Install".',
    installAndroidPreviewNote:
      'If using an embedded preview frame, open the live HTTPS app URL directly in Chrome to enable one-tap installation.',
    installIosButton: 'Install on iPhone / iPad',
    installIosTitle: 'Install ACG on iPhone / iPad',
    installIosStep1: 'Tap the Share icon in your Safari browser toolbar.',
    installIosStep2: 'Scroll down and tap "Add to Home Screen", then tap Add.',
    closeButton: 'Close',
    offlineBanner: 'Offline Mode — Saved Duty Points available; live Maps require internet.',

    // PWA Update Banner
    updateAvailableTitle: 'New Update Available',
    updateAvailableSubtitle: 'A new version of ACG is ready. Update now to get the latest improvements.',
    updateNowButton: 'Update Now',
    updateLaterButton: 'Later',

    // Guards Directory
    guardsTitle: 'GUARDS DIRECTORY',
    guardsSubtitle: 'Campus security staff registry, contacts, and quick dialing',
    guardsTotalCountBadge: (count: number) => `${count} Registered Guards`,
    guardsWithPhoneBadge: (count: number) => `${count} With Mobile`,
    searchGuardsPlaceholder: 'Search by guard name or phone...',
    searchGuardsAria: 'Search guards by name or phone',
    addGuardButton: 'Add Guard',
    bulkAddButton: 'Bulk Add',
    callButton: 'Call',
    noPhoneLabel: 'No phone',
    editGuardTooltip: 'Edit Guard',
    deleteGuardTooltip: 'Delete Guard',
    showingGuardsCount: (shown: number, total: number) => `Showing ${shown} of ${total} guards`,
    noGuardsFoundTitle: 'No security guards found',
    noGuardsFoundDesc: 'Try adjusting your search query or add a new security guard.',
    clearSearchButton: 'Clear search',

    // Add / Edit Guard Modal
    addGuardModalTitle: 'Add Security Guard',
    editGuardModalTitle: 'Edit Security Guard',
    guardFullNameLabel: 'Full Name *',
    guardFullNamePlaceholder: 'e.g. Suresh Kumar P',
    guardPhoneLabel: 'Mobile Number (Optional)',
    guardPhonePlaceholder: 'e.g. 9847123456',
    guardBadgeLabel: 'Badge / ID Number (Optional)',
    guardBadgePlaceholder: 'e.g. ACG-081',
    saveGuardButton: 'Save Guard',
    saveChangesButton: 'Save Changes',
    guardNameRequiredError: 'Please enter the guard\'s full name.',

    // Bulk Add Modal
    bulkAddModalTitle: 'Bulk Add Security Guards',
    bulkAddInstructions: 'Enter or paste multiple guard names, one name per line. Optional: you can include a phone number separated by a comma (e.g. "Suresh Kumar, 9847123456").',
    bulkAddTextareaPlaceholder: 'Suresh Kumar P\nRajendran Pillai, 9447102938\nVijayan K\nRadhakrishnan M',
    bulkAddDetectedCount: (count: number) => `${count} guard name${count === 1 ? '' : 's'} detected`,
    bulkAddSubmitButton: (count: number) => `Add ${count} Guard${count === 1 ? '' : 's'}`,
    bulkAddEmptyError: 'Please enter at least one guard name.',

    // Delete Guard Modal
    deleteGuardConfirmTitle: 'Remove Security Guard?',
    deleteGuardConfirmMessage: (name: string) => `Are you sure you want to remove "${name}" from the guards directory? This action cannot be undone.`,
    deleteGuardButton: 'Delete Guard',

    // Guard Types & Breakdown
    guardTypeLabel: 'Guard Type *',
    guardTypeSelectPrompt: 'Select guard category (HR, DW, AGENCY)',
    typeHRLabel: 'HR',
    typeDWLabel: 'DW',
    typeAGENCYLabel: 'AGENCY',
    typeHRDescription: 'Permanent Staff',
    typeDWDescription: 'Daily Wage',
    typeAGENCYDescription: 'Security Agency',
    filterAll: 'All',
    categoryBreakdownTitle: 'Staff Category Distribution',
    countHR: (count: number) => `HR: ${count}`,
    countDW: (count: number) => `DW: ${count}`,
    countAGENCY: (count: number) => `AGENCY: ${count}`,
    countTotal: (count: number) => `Total: ${count}`,
    addPhone: 'Add Phone',
    bulkDefaultTypeLabel: 'Default Guard Type for Batch',

    // Supabase Admin Access & Cloud Sync
    adminAccessTitle: 'Admin Access (Staff View)',
    adminActiveTitle: 'Admin Mode Active',
    adminSignedInAs: (email: string) =>
      email ? `Signed in as ${email}` : 'Signed in as Campus Security Admin',
    staffReadOnlyNotice:
      'Staff can view all duty points, GPS navigation, and guard contacts. Admin sign-in is required to make changes.',
    adminSignInButton: 'Admin Sign In',
    adminSigningInButton: 'Signing In...',
    adminSignOutButton: 'Sign Out',
    adminSignInModalTitle: 'Admin Sign In',
    adminSignInModalSubtitle:
      'Sign in with your authorized Admin account to add, edit, delete, or restore shared campus data.',
    adminEmailLabel: 'Admin Email',
    adminEmailPlaceholder: 'admin@example.com',
    adminPasswordLabel: 'Password',
    adminPasswordPlaceholder: 'Enter admin password',
    adminSignInFailed: 'Admin sign-in failed. Please check your email and password.',
    cloudEmptySyncHint: (points: number, guards: number) =>
      `Shared cloud database is currently empty. Sync your local ${points} duty points and ${guards} guards to Supabase.`,
    cloudManualSyncHint: (points: number, guards: number) =>
      `Push current ${points} duty points and ${guards} guards to shared Supabase database.`,
    cloudSyncButton: 'Sync Local Data to Cloud',
    cloudSyncingButton: 'Syncing to Cloud...',
    cloudSyncSuccess: (points: number, guards: number) =>
      `Synced ${points} duty points and ${guards} guards to the shared cloud database.`,
    supabaseOfflineWriteError:
      'You are offline. Changes cannot be saved until your internet connection is restored.',
    supabaseMissingRpcError:
      'Required Supabase restore function is not installed in the database yet. Ask your admin to run the required SQL.',
    supabaseAdminRequiredError:
      'Admin sign-in is required to add, edit, delete, or restore data.',
    supabaseDuplicatePointError:
      'A duty point with this number or ID already exists in the shared database.',
    supabaseDuplicateRecordError:
      'This record already exists in the shared database.',
    supabaseGenericWriteError:
      'Could not save changes to the shared database. Please try again.',
    supabaseConflictError:
      'This record was updated elsewhere. Latest cloud data has been refreshed—please review and try again.',
  },

  ml: {
    appName: 'AMRITA CAMPUS GUARD',
    languageToggleLabel: 'ഭാഷ',
    englishLabel: 'English',
    malayalamLabel: 'മലയാളം',

    // Navigation & Header
    navHome: 'ഹോം',
    navCampusMap: 'ക്യാമ്പസ് മാപ്പ്',
    navDutyPoints: (count: number) => `ഡ്യൂട്ടി പോയിന്റുകൾ (${count})`,
    navPointsShort: (count: number) => `പോയിന്റുകൾ (${count})`,
    navGuards: 'ഗാർഡുകൾ',
    navGuardsCount: (count: number) => `ഗാർഡുകൾ (${count})`,
    navGuardsShort: (count: number) => `ഗാർഡുകൾ (${count})`,
    addPoint: 'പോയിന്റ് ചേർക്കുക',
    primaryNavAria: 'പ്രധാന നാവിഗേഷൻ',
    mobileNavAria: 'മൊബൈൽ നാവിഗേഷൻ',

    // Quota banner
    quotaPrefix:
      'Google Maps Platform പരിധി അവസാനിച്ചു. നിങ്ങൾ ആപ്പ് ഉടമയാണെങ്കിൽ അക്കൗണ്ട് പുതുക്കുന്നതിനുള്ള നിർദ്ദേശങ്ങൾക്കായി',
    quotaLink: 'മാപ്സ് ഡെവലപ്പർ സൈറ്റ്',
    quotaSuffix: 'സന്ദർശിക്കുക.',

    // Home Screen
    heroSubtitle:
      'ഇന്ററാക്ടീവ് OpenStreetMap റോഡ് മാപ്പ്, നമ്പർ ചെയ്ത ഗാർഡ് പോസ്റ്റുകൾ, വേഗത്തിലുള്ള ലൊക്കേഷൻ തിരയൽ എന്നിവയുള്ള ക്യാമ്പസ് സുരക്ഷാ ഡ്യൂട്ടി മാനേജ്‌മെന്റ്.',
    openCampusMap: 'ക്യാമ്പസ് മാപ്പ് തുറക്കുക',
    quickSearchPlaceholder:
      'പേര് അല്ലെങ്കിൽ നമ്പർ ഉപയോഗിച്ച് തിരയുക (ഉദാ: Main Gate, 5)...',
    quickSearchAria: 'ഡ്യൂട്ടി സ്ഥലങ്ങൾ വേഗത്തിൽ തിരയുക',
    findButton: 'തിരയുക',

    capacityTitle: 'ഡ്യൂട്ടി നെറ്റ്‌വർക്ക് ശേഷി',
    capacitySubtitle:
      '8 സാമ്പിൾ ചെക്ക്പോയിന്റുകളിൽ നിന്ന് 76 ക്യാമ്പസ് ഡ്യൂട്ടി പോയിന്റുകൾ വരെ വിപുലീകരിക്കാം',
    activePosts: (count: number) => `${count} സജീവ പോസ്റ്റുകൾ`,
    patrolRoutes: (count: number) => `${count} പട്രോൾ റൂട്ടുകൾ`,
    standbyCount: (count: number) => `${count} സ്റ്റാൻഡ്‌ബൈ`,
    gpsAvailableRatio: (gps: number, total: number) => `${gps}/${total} GPS ലഭ്യമാണ്`,
    slotsAvailable: (slots: number) => `${slots} സ്ലോട്ടുകൾ ലഭ്യമാണ്`,

    // Supervisory Team
    supervisoryTeamTitle: 'മേൽനോട്ട സംഘം',
    supervisoryTeamSubtitle: 'ക്യാമ്പസ് സെക്യൂരിറ്റി അഡ്മിനിസ്ട്രേഷൻ & പ്രവർത്തനങ്ങൾ',
    supervisorLabel: 'സൂപ്പർവൈസർ',
    supervisorName: 'മി. സതീഷ് പി (Mr. Satheesh P)',
    supervisorRoleDescription: 'ക്യാമ്പസ് സെക്യൂരിറ്റി ഇൻ-ചാർജ്',
    supervisorActiveDuty: 'സജീവം',
    assistantSupervisorsTitle: 'അസിസ്റ്റന്റ് സൂപ്പർവൈസർമാർ',
    assistantSupervisorLabel: 'അസിസ്റ്റന്റ് സൂപ്പർവൈസർ',
    assistantSupervisor1: 'കിഷോർ കെ നായർ (Kishor K Nair)',
    assistantSupervisor2: 'മനോജ് ആർ (Manoj R)',
    assistantSupervisor3: 'സബീഷ് സി (Sabeesh C)',
    mainGateLabel: 'മെയിൻ ഗേറ്റ്',
    mainGateTag: '24/7 സുരക്ഷാ ഗേറ്റ്',
    mainGateContactLabel: 'മൊബൈൽ: 8589057267',
    mainGatePhoneNumber: '8589057267',
    callMainGateButton: 'വിളിക്കുക',

    quickActionsTitle: 'വേഗത്തിലുള്ള പ്രവർത്തനങ്ങൾ',
    addDutyPoint: 'ഡ്യൂട്ടി പോയിന്റ് ചേർക്കുക',
    manageAllPoints: 'എല്ലാ പോയിന്റുകളും കാണുക',

    // Backup & Restore
    backupTitle: 'ബാക്കപ്പ് & റീസ്റ്റോർ',
    backupSubtitle:
      'എല്ലാ ഡ്യൂട്ടി പോയിന്റുകളുടെയും പൂർണ്ണ JSON ബാക്കപ്പ് ഡൗൺലോഡ് ചെയ്യുക അല്ലെങ്കിൽ സേവ് ചെയ്ത ഫയലിൽ നിന്ന് റീസ്റ്റോർ ചെയ്യുക.',
    exportBackup: 'ബാക്കപ്പ് എക്‌സ്‌പോർട്ട്',
    importRestoreBackup: 'ബാക്കപ്പ് ഇംപോർട്ട് / റീസ്റ്റോർ',
    selectBackupFileAria: 'റീസ്റ്റോർ ചെയ്യാൻ JSON ബാക്കപ്പ് ഫയൽ തിരഞ്ഞെടുക്കുക',
    dismissMessageAria: 'സന്ദേശം അടയ്ക്കുക',
    backupExportSuccess: (count: number, filename: string) =>
      `ബാക്കപ്പ് എക്‌സ്‌പോർട്ട് ചെയ്തു: ${count} ഡ്യൂട്ടി ${
        count === 1 ? 'പോയിന്റ്' : 'പോയിന്റുകൾ'
      } ${filename}-ലേക്ക് സേവ് ചെയ്തു.`,
    backupExportError:
      'ബാക്കപ്പ് ഫയൽ തയ്യാറാക്കാനായില്ല. ദയവായി വീണ്ടും ശ്രമിക്കുക.',
    backupReadError:
      'തിരഞ്ഞെടുത്ത ഫയൽ വായിക്കാനായില്ല. ദയവായി സാധുവായ JSON ബാക്കപ്പ് തിരഞ്ഞെടുക്കുക.',
    restoreSuccess: (count: number, filename: string, safetyFilename: string) =>
      `${filename}-ൽ നിന്ന് ${count} ഡ്യൂട്ടി ${
        count === 1 ? 'പോയിന്റ്' : 'പോയിന്റുകൾ'
      } റീസ്റ്റോർ ചെയ്തു. പഴയ ഡാറ്റയുടെ സുരക്ഷാ ബാക്കപ്പ് ഡൗൺലോഡ് ചെയ്തു (${safetyFilename}).`,
    restoreError:
      'ബാക്കപ്പ് ഡാറ്റ സേവ് ചെയ്യുന്നതിനിടെ റീസ്റ്റോർ പരാജയപ്പെട്ടു. നിലവിലെ ഡാറ്റ മാറ്റമില്ലാതെ സൂക്ഷിച്ചിരിക്കുന്നു.',
    restoreDialogTitle: 'നിലവിലെ ഡ്യൂട്ടി പോയിന്റുകൾ മാറ്റണോ?',
    cancelRestoreAria: 'റീസ്റ്റോർ റദ്ദാക്കുക',
    restoreDialogSummaryPrefix: 'ബാക്കപ്പിൽ',
    restoreDialogPointsLabel: (count: number) =>
      `ഡ്യൂട്ടി ${count === 1 ? 'പോയിന്റ്' : 'പോയിന്റുകൾ'} ഉണ്ട്`,
    restoreDialogGuardsLabel: (count: number) =>
      `ഒപ്പം ${count} സെക്യൂരിറ്റി ഗാർഡുകളും`,
    restoreDialogCurrentlySaved: (count: number) =>
      `(നിലവിൽ ${count} എണ്ണം സേവ് ചെയ്തിട്ടുണ്ട്).`,
    restoreDialogSafetyNote:
      'റീസ്റ്റോർ ചെയ്യുന്നതിന് മുമ്പ് നിലവിലുള്ള ഡ്യൂട്ടി പോയിന്റുകളുടെ ഒരു ബാക്കപ്പ് സ്വയമേവ ഡൗൺലോഡ് ചെയ്യപ്പെടും.',
    cancel: 'റദ്ദാക്കുക',
    backupCurrentAndRestore: 'ബാക്കപ്പ് എടുത്ത് റീസ്റ്റോർ ചെയ്യുക',

    // Campus Duty Locations grid
    campusDutyLocations: 'ക്യാമ്പസ് ഡ്യൂട്ടി സ്ഥലങ്ങൾ',
    campusDutyLocationsSubtitle:
      'പകൽ, രാത്രി ഡ്യൂട്ടി വിവരങ്ങൾ കാണാൻ ഏതെങ്കിലും പോയിന്റിൽ ടാപ്പ് ചെയ്യുക',
    viewFullList: 'മുഴുവൻ പട്ടിക കാണുക',
    showAllLocations: (count: number) => `എല്ലാ ${count} സ്ഥലങ്ങളും കാണിക്കുക`,
    showAllPoints: 'എല്ലാ പോയിന്റുകളും കാണിക്കുക',
    gpsAvailable: 'GPS ലഭ്യമാണ്',
    gpsPending: 'GPS കാത്തിരിക്കുന്നു',

    // Sample Reset Footer
    sampleDatasetFooter:
      '8 പ്രധാന ക്യാമ്പസ് സുരക്ഷാ പോസ്റ്റുകളുമായി സാമ്പിൾ ഡാറ്റ സജ്ജമാക്കിയിരിക്കുന്നു.',
    resetSamplePoints: '8 സാമ്പിൾ പോയിന്റുകളിലേക്ക് റീസെറ്റ്',
    restoreDefaultConfirmText: 'പ്രാഥമിക 8 സ്ഥലങ്ങൾ പുനഃസ്ഥാപിക്കണോ?',
    confirmReset: 'റീസെറ്റ് സ്ഥിരീകരിക്കുക',

    // Duty Points List
    dutyPointsTitle: 'ഡ്യൂട്ടി പോയിന്റുകൾ',
    locationsConfigured: (count: number, max: number) =>
      `${max}-ൽ ${count} സ്ഥലങ്ങൾ സജ്ജമാക്കി`,
    listSearchPlaceholder: 'സ്ഥലത്തിന്റെ പേര്, #, അല്ലെങ്കിൽ സോൺ തിരയുക...',
    listSearchAria: 'ഡ്യൂട്ടി പോയിന്റുകളുടെ പട്ടിക തിരയുക',
    clearSearchAria: 'തിരയൽ മായ്ക്കുക',
    allCategories: (count: number) => `എല്ലാം (${count})`,
    noLocationsFound: 'ഡ്യൂട്ടി സ്ഥലങ്ങൾ കണ്ടെത്തിയില്ല',
    noLocationsHint:
      'മറ്റൊരു തിരയൽ പദം നൽകുക അല്ലെങ്കിൽ ഫിൽട്ടറുകൾ പുനഃസജ്ജമാക്കുക.',
    clearSearchAndFilters: 'തിരയലും ഫിൽട്ടറുകളും മായ്ക്കുക',
    editDutyPointTitle: 'ഡ്യൂട്ടി പോയിന്റ് തിരുത്തുക',
    editPointAria: (name: string) => `${name} തിരുത്തുക`,

    // Duty Point Details View
    back: 'തിരികെ',
    editPoint: 'പോയിന്റ് തിരുത്തുക',
    edit: 'തിരുത്തുക',
    dutyPointBadge: (num: number) => `ഡ്യൂട്ടി പോയിന്റ് #${num}`,
    dutyShiftSelectionAria: 'ഡ്യൂട്ടി ഷിഫ്റ്റ് തിരഞ്ഞെടുക്കൽ',
    dayDutyTitle: 'പകൽ ഡ്യൂട്ടി',
    dayDutyShowing: 'പകൽ നിർദ്ദേശങ്ങൾ കാണിക്കുന്നു',
    dayDutyTapHint: 'പകൽ നിർദ്ദേശങ്ങൾ കാണാൻ ടാപ്പ് ചെയ്യുക',
    nightDutyTitle: 'രാത്രി ഡ്യൂട്ടി',
    nightDutyShowing: 'രാത്രി നിർദ്ദേശങ്ങൾ കാണിക്കുന്നു',
    nightDutyTapHint: 'രാത്രി നിർദ്ദേശങ്ങൾ കാണാൻ ടാപ്പ് ചെയ്യുക',
    dayInstructionsHeading: 'പകൽ ഡ്യൂട്ടി നിർദ്ദേശങ്ങൾ',
    nightInstructionsHeading: 'രാത്രി ഡ്യൂട്ടി നിർദ്ദേശങ്ങൾ',
    fallbackInstructionsHint: (isDay: boolean) =>
      `സേവ് ചെയ്ത പൊതു നിർദ്ദേശങ്ങളാണ് കാണിക്കുന്നത്. പ്രത്യേകം ${
        isDay ? 'പകൽ ഡ്യൂട്ടി' : 'രാത്രി ഡ്യൂട്ടി'
      } നിർദ്ദേശങ്ങൾ ചേർക്കാൻ തിരുത്തുക ടാപ്പ് ചെയ്യുക.`,
    noInstructionsMessage: (isDay: boolean, num: number, name: string) =>
      `#${num} ${name}-നായി ${
        isDay ? 'പകൽ ഡ്യൂട്ടി' : 'രാത്രി ഡ്യൂട്ടി'
      } നിർദ്ദേശങ്ങൾ ഇതുവരെ ചേർത്തിട്ടില്ല.`,
    addShiftInstructionsButton: (isDay: boolean) =>
      `+ ${isDay ? 'പകൽ ഡ്യൂട്ടി' : 'രാത്രി ഡ്യൂട്ടി'} നിർദ്ദേശങ്ങൾ ചേർക്കുക`,
    showInMap: 'മാപ്പിൽ കാണിക്കുക',

    // Duty Point Modal
    modalEditTitle: (num: number) => `ഡ്യൂട്ടി പോയിന്റ് #${num} തിരുത്തുക`,
    modalAddTitle: 'ഡ്യൂട്ടി പോയിന്റ് ചേർക്കുക',
    closeModalAria: 'മോഡൽ അടയ്ക്കുക',
    postNumberLabel: 'പോസ്റ്റ് #',
    locationNameLabel: 'സ്ഥലത്തിന്റെ പേര്',
    locationNamePlaceholder: 'ഉദാ: Main Gate, Hostel Block A',
    zoneTypeLabel: 'സോൺ തരം',
    dutyStatusLabel: 'ഡ്യൂട്ടി നില',
    shiftScheduleLabel: 'ഷിഫ്റ്റ് സമയം',
    shiftSchedulePlaceholder: 'ഉദാ: 24/7 Post, Day Shift, Night Watch',
    markerColorLabel: 'മാർക്കർ നിറം',
    selectColorAria: (label: string) => `${label} നിറം തിരഞ്ഞെടുക്കുക`,
    gpsCoordinatesLabel: 'GPS കോർഡിനേറ്റുകൾ',
    clear: 'മായ്ക്കുക',
    pickOnMap: 'മാപ്പിൽ തിരഞ്ഞെടുക്കുക',
    gettingGpsLocation: 'GPS സ്ഥാനം കണ്ടെത്തുന്നു...',
    getCurrentGpsLocation: 'നിലവിലെ GPS സ്ഥാനം നേടുക',
    gpsCaptureSuccess: (accuracy: number) =>
      `GPS സ്ഥാനം ലഭിച്ചു (±${accuracy}മി. കൃത്യത). സൂക്ഷിക്കാൻ മാറ്റങ്ങൾ സേവ് ചെയ്യുക.`,
    latitudeLabel: 'അക്ഷാംശം (Latitude)',
    longitudeLabel: 'രേഖാംശം (Longitude)',
    notSetPlaceholder: 'സജ്ജമാക്കിയിട്ടില്ല',
    generalDutyNotesLabel: 'പൊതുവായ ഡ്യൂട്ടി കുറിപ്പുകൾ',
    generalDutyNotesPlaceholder:
      'ചെക്ക്പോയിന്റിന്റെ പൊതു വിവരങ്ങൾ അല്ലെങ്കിൽ പങ്കിട്ട നിർദ്ദേശങ്ങൾ...',
    dayInstructionsLabel: 'പകൽ ഡ്യൂട്ടി നിർദ്ദേശങ്ങൾ',
    dayInstructionsPlaceholder:
      'പകൽ സമയത്തെ ഡ്യൂട്ടി, പ്രവേശന പരിശോധന, സന്ദർശക നിയമങ്ങൾ...',
    nightInstructionsLabel: 'രാത്രി ഡ്യൂട്ടി നിർദ്ദേശങ്ങൾ',
    nightInstructionsPlaceholder:
      'രാത്രി പട്രോൾ റൗണ്ടുകൾ, ലോക്കപ്പ് പരിശോധന, വെളിച്ചവും സുരക്ഷാ നിരീക്ഷണവും...',
    deletePoint: 'പോയിന്റ് ഇല്ലാതാക്കുക',
    confirmDelete: 'ഇല്ലാതാക്കൽ സ്ഥിരീകരിക്കുക',
    saveChanges: 'മാറ്റങ്ങൾ സേവ് ചെയ്യുക',
    coordPairError:
      'അക്ഷാംശവും രേഖാംശവും രണ്ടും നൽകുക, അല്ലെങ്കിൽ രണ്ടും ഒഴിച്ചിടുക.',
    latRangeError: 'അക്ഷാംശം (Latitude) -90 നും 90 നും ഇടയിലുള്ള സാധുവായ സംഖ്യയായിരിക്കണം.',
    lngRangeError: 'രേഖാംശം (Longitude) -180 നും 180 നും ഇടയിലുള്ള സാധുവായ സംഖ്യയായിരിക്കണം.',

    // Map & Live Navigation
    mapSearchPlaceholder: 'ഡ്യൂട്ടി പോയിന്റ് അല്ലെങ്കിൽ # തിരയുക...',
    mapSearchAria: 'മാപ്പിൽ ഡ്യൂട്ടി സ്ഥലങ്ങൾ തിരയുക',
    clearMapSearchAria: 'മാപ്പ് തിരയൽ മായ്ക്കുക',
    noMapMatches: (query: string) => `"${query}"-ന് അനുയോജ്യമായ പോയിന്റുകളില്ല`,
    labelsButton: 'ലേബലുകൾ',
    hideMarkerNamesTitle: 'മാർക്കർ പേരുകൾ മറയ്ക്കുക',
    showAllMarkerNamesTitle: 'എല്ലാ മാർക്കർ പേരുകളും കാണിക്കുക',
    pickGpsTitle: (label: string) =>
      `${label}-നായി GPS സജ്ജമാക്കാൻ റോഡ് മാപ്പിൽ ടാപ്പ് ചെയ്യുക`,
    pickGpsSubtitle:
      'മാപ്പ് നീക്കാൻ ഡ്രാഗ് ചെയ്യുക · കൃത്യമായ സ്ഥലത്തിനായി + / - അല്ലെങ്കിൽ പിഞ്ച് സൂം ഉപയോഗിക്കുക',
    dutyPointDefaultLabel: 'ഡ്യൂട്ടി പോയിന്റ്',
    pendingGpsBanner: (count: number) =>
      `${count} ${count === 1 ? 'പോസ്റ്റിന്' : 'പോസ്റ്റുകൾക്ക്'} GPS കോർഡിനേറ്റുകൾ നൽകാനുണ്ട്`,
    hide: 'മറയ്ക്കുക',
    assign: 'നൽകുക',
    locatingGps: 'GPS കണ്ടെത്തുന്നു...',
    gpsLiveStatus: (accuracy: number) => `GPS ലൈവ് · ±${accuracy}മി.`,
    routeButton: 'റൂട്ട്',
    centerButton: 'കേന്ദ്രീകരിക്കുക',
    retryGps: 'വീണ്ടും ശ്രമിക്കുക',
    routeFromLiveGps: 'ലൈവ് GPS-ൽ നിന്നുള്ള റൂട്ട്',
    closeRouteNavAria: 'റൂട്ട് നാവിഗേഷൻ അടയ്ക്കുക',
    selectDestinationAria: 'ലക്ഷ്യസ്ഥാന ഡ്യൂട്ടി പോയിന്റ് തിരഞ്ഞെടുക്കുക',
    showRoute: 'റൂട്ട് കാണിക്കുക',
    hideRoute: 'റൂട്ട് മറയ്ക്കുക',
    walking: 'നടത്തം',
    driving: 'ഡ്രൈവിംഗ്',
    walkShort: 'നടത്തം',
    driveShort: 'ഡ്രൈവ്',
    calculatingRoute: (mode: 'WALKING' | 'DRIVING') =>
      `${mode === 'WALKING' ? 'നടത്ത' : 'ഡ്രൈവിംഗ്'} റൂട്ട് കണക്കാക്കുന്നു...`,
    waitingForLiveGps: 'നിങ്ങളുടെ ലൈവ് GPS സ്ഥാനത്തിനായി കാത്തിരിക്കുന്നു...',
    autoUpdatesOnMovement: 'നീക്കത്തിനനുസരിച്ച് സ്വയം പുതുക്കും',
    dismissLocationNoticeAria: 'സ്ഥാന അറിയിപ്പ് അടയ്ക്കുക',

    // Map InfoWindows
    shiftLabel: 'ഷിഫ്റ്റ്:',
    yourLiveLocation: 'നിങ്ങളുടെ ലൈവ് സ്ഥാനം',
    yourCurrentGpsTitle: (accuracy: number) =>
      `നിങ്ങളുടെ നിലവിലെ GPS സ്ഥാനം (±${accuracy}മി.)`,
    yourCurrentGpsAria: 'നിങ്ങളുടെ നിലവിലെ ലൈവ് GPS സ്ഥാനം',
    latShort: 'അക്ഷാംശം',
    lngShort: 'രേഖാംശം',
    gpsAccuracyLiveText: (accuracy: number) =>
      `GPS കൃത്യത: ±${accuracy}മി. · ലൈവ് ട്രാക്കിംഗ് സജീവം`,
    currentSavedGpsPin: 'നിലവിലെ GPS',
    currentSavedCoordsTitle: 'നിലവിൽ സേവ് ചെയ്ത കോർഡിനേറ്റുകൾ',

    // Map Selected Point Card
    closeLocationDetailsAria: 'സ്ഥല വിവരങ്ങൾ അടയ്ക്കുക',
    noGpsSavedYet: 'GPS കോർഡിനേറ്റുകൾ ഇതുവരെ സേവ് ചെയ്തിട്ടില്ല',
    goToLocation: 'സ്ഥലത്തേക്ക് പോകുക',
    startNavigation: 'നാവിഗേഷൻ ആരംഭിക്കുക',
    previousDutyPointAria: 'മുൻപത്തെ ഡ്യൂട്ടി പോയിന്റ്',
    nextDutyPointAria: 'അടുത്ത ഡ്യൂട്ടി പോയിന്റ്',
    focusDutyPointAria: 'മാപ്പിൽ ഡ്യൂട്ടി പോയിന്റ് ഫോക്കസ് ചെയ്യുക',
    focusTitle: 'ഫോക്കസ്',
    setGps: 'GPS നൽകുക',

    // Map Right Controls
    myLocation: 'എന്റെ സ്ഥാനം',
    recenter: 'റീസെന്റർ',
    recenterNavAria: 'എന്റെ സ്ഥാനത്തേക്ക് നാവിഗേഷൻ കേന്ദ്രീകരിക്കുക',
    centerMyLocAria: 'എന്റെ നിലവിലെ സ്ഥാനത്തേക്ക് മാപ്പ് കേന്ദ്രീകരിക്കുക',
    zoomInAria: 'മാപ്പ് വലുതാക്കുക',
    zoomInTitle: 'സൂം ഇൻ',
    zoomOutAria: 'മാപ്പ് ചെറുതാക്കുക',
    zoomOutTitle: 'സൂം ഔട്ട്',
    fitRouteAria: 'മുഴുവൻ റൂട്ടും മാപ്പിൽ കാണിക്കുക',
    fitRouteTitle: 'മുഴുവൻ റൂട്ട് കാണുക',
    fitDutyPointsAria: 'എല്ലാ ഡ്യൂട്ടി പോയിന്റുകളും മാപ്പിൽ കാണിക്കുക',
    fitDutyPointsTitle: 'പോയിന്റുകൾ മാപ്പിൽ ഒതുക്കുക',

    // Live Navigation Header & Bottom Card
    destinationReached: 'ലക്ഷ്യസ്ഥാനത്ത് എത്തി',
    arrivedMessage: (num: number, name: string) =>
      `നിങ്ങൾ #${num} ${name}-ൽ എത്തിച്ചേർന്നു`,
    recalculatingRoute: 'റൂട്ട് വീണ്ടും കണക്കാക്കുന്നു...',
    mapPausedRecenter: 'മാപ്പ് നിർത്തിയിരിക്കുന്നു · റീസെന്റർ ടാപ്പ് ചെയ്യുക',
    liveNavModeLabel: (mode: 'WALKING' | 'DRIVING', headingUp: boolean) =>
      `ലൈവ് ${mode === 'WALKING' ? 'നടത്തം' : 'ഡ്രൈവിംഗ്'}${
        headingUp ? ' · ദിശാമുഖം' : ''
      }`,
    northUpAria: 'വടക്ക്-മുകളിൽ ദിശയിലേക്ക് മാപ്പ് മാറ്റുക',
    headingUpAria: 'ചലന ദിശ അനുസരിച്ച് മാപ്പ് തിരിക്കുക',
    headingUpOnTitle: 'ദിശാമുഖ റൊട്ടേഷൻ സജീവം',
    northUpModeTitle: 'വടക്ക്-മുകളിൽ മോഡ്',
    centerNavCameraAria: 'ലൈവ് സ്ഥാനത്തേക്ക് ക്യാമറ കേന്ദ്രീകരിക്കുക',
    centerOnMeTitle: 'എന്നിൽ കേന്ദ്രീകരിക്കുക',
    etaLabel: (clock: string) => `എത്തുന്ന സമയം ${clock}`,
    updatingRouteDot: '· റൂട്ട് പുതുക്കുന്നു...',
    preparingNavigation: 'നാവിഗേഷൻ തയ്യാറാക്കുന്നു...',
    weakGpsWarning: (accuracy: number) =>
      `ദുർബലമായ GPS സിഗ്നൽ (±${accuracy}മി.) — കൃത്യത മെച്ചപ്പെടുന്നതുവരെ നിലവിലെ റൂട്ട് നിലനിർത്തുന്നു.`,
    exitNavigation: 'നാവിഗേഷൻ അവസാനിപ്പിക്കുക',

    // GPS Signal Badges
    gpsLostLabel: 'GPS നഷ്ടപ്പെട്ടു',
    acquiringGpsLabel: 'GPS ലഭ്യമാക്കുന്നു',
    gpsStrongLabel: (accuracy: number) => `ശക്തം · ±${accuracy}മി.`,
    gpsGoodLabel: (accuracy: number) => `നല്ലത് · ±${accuracy}മി.`,
    gpsWeakLabel: (accuracy: number) => `ദുർബലം · ±${accuracy}മി.`,

    // Dynamic Map / Route / Geolocation Errors
    routeGpsUnavailable:
      'നിങ്ങളുടെ ലൈവ് GPS സ്ഥാനം ലഭ്യമല്ല. ലൊക്കേഷൻ അനുമതി നൽകി "എന്റെ സ്ഥാനം" ടാപ്പ് ചെയ്യുക.',
    routePointGpsPending: (num: number, name: string) =>
      `#${num} ${name}-ന് GPS നൽകിയിട്ടില്ല. ആദ്യം "GPS നൽകുക" അല്ലെങ്കിൽ "തിരുത്തുക" ടാപ്പ് ചെയ്ത് കോർഡിനേറ്റുകൾ സേവ് ചെയ്യുക.`,
    routeInvalidDest: 'സാധുവായ ഒരു ലക്ഷ്യസ്ഥാന ഡ്യൂട്ടി പോയിന്റ് തിരഞ്ഞെടുക്കുക.',
    routeNotFound:
      'നിങ്ങളുടെ നിലവിലെ സ്ഥാനത്തിനും ഈ ഡ്യൂട്ടി പോയിന്റിനും ഇടയിൽ റൂട്ട് കണ്ടെത്താനായില്ല.',
    routeQuotaError:
      'റൂട്ടിംഗ് സേവനം ഇപ്പോൾ തിരക്കിലാണ്. ദയവായി അൽപ്പസമയത്തിന് ശേഷം വീണ്ടും ശ്രമിക്കുക.',
    routeZeroResults:
      'ഈ യാത്രാ രീതിയിൽ റൂട്ട് കണ്ടെത്താനായില്ല. നടത്തവും ഡ്രൈവിംഗും തമ്മിൽ മാറ്റി ശ്രമിക്കുക.',
    routeGenericError:
      'ഇപ്പോൾ റൂട്ട് കണക്കാക്കൽ ലഭ്യമല്ല. ഇന്റർനെറ്റ് കണക്ഷൻ പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.',

    // Map Load States
    mapsKeyMissingTitle: 'OpenStreetMap സേവന അറിയിപ്പ്',
    mapsKeyMissingPrefix: 'API കീ ഇല്ലാതെ തന്നെ',
    mapsKeyMissingSuffix:
      'വഴി മാപ്പ് ടൈലുകൾ നേരിട്ട് ലോഡ് ചെയ്യുന്നു. നിങ്ങളുടെ ഡ്യൂട്ടി പോയിന്റുകളും ബാക്കപ്പ് സൗകര്യങ്ങളും തുടർന്നും ഉപയോഗിക്കാം.',
    mapsLoadErrorTitle: 'മാപ്പ് ടൈലുകൾ ലോഡ് ചെയ്യാനായില്ല',
    mapsLoadErrorBody:
      'ദയവായി നിങ്ങളുടെ നെറ്റ്‌വർക്ക് കണക്ഷൻ പരിശോധിച്ച് പേജ് റീലോഡ് ചെയ്യുക.',

    // PWA Install & Offline
    installAppTitle: 'AMRITA CAMPUS GUARD ഇൻസ്റ്റാൾ ചെയ്യുക',
    installAppSubtitle:
      'വേഗത്തിലുള്ള ഫുൾ-സ്ക്രീൻ തുറക്കലിനും ഓഫ്‌ലൈൻ ഡ്യൂട്ടി വിവരങ്ങൾക്കും ACG ഹോം സ്ക്രീനിലേക്ക് ചേർക്കുക.',
    installAppButton: 'ആപ്പ് ഇൻസ്റ്റാൾ ചെയ്യുക',
    installingAppButton: 'ഇൻസ്റ്റാൾ ചെയ്യുന്നു...',
    installAppSuccess:
      'AMRITA CAMPUS GUARD ഇൻസ്റ്റാൾ ചെയ്തു. ഇനി നിങ്ങളുടെ ഹോം സ്ക്രീനിൽ നിന്ന് നേരിട്ട് ACG തുറക്കാം.',
    installAndroidTitle: 'Android Chrome-ൽ ACG ഇൻസ്റ്റാൾ ചെയ്യുക',
    installAndroidStep1: 'ബ്രൗസറിന്റെ മുകളിൽ വലതുവശത്തുള്ള Chrome മെനു ഐക്കണിൽ ടാപ്പ് ചെയ്യുക',
    installAndroidStep2: '"Install app" അല്ലെങ്കിൽ "Add to Home screen" തിരഞ്ഞെടുക്കുക.',
    installAndroidStep3: '"Install" ടാപ്പ് ചെയ്ത് സ്ഥിരീകരിക്കുക.',
    installAndroidPreviewNote:
      'എംബഡഡ് പ്രിവ്യൂവിലാണ് തുറന്നിരിക്കുന്നതെങ്കിൽ, വൺ-ടാപ്പ് ഇൻസ്റ്റാളേഷനായി ലൈവ് HTTPS URL നേരിട്ട് Chrome-ൽ തുറക്കുക.',
    installIosButton: 'iPhone / iPad-ൽ ഇൻസ്റ്റാൾ ചെയ്യുക',
    installIosTitle: 'iPhone / iPad-ൽ ACG ഇൻസ്റ്റാൾ ചെയ്യുക',
    installIosStep1: 'Safari ടൂൾബാറിലെ Share ഐക്കണിൽ ടാപ്പ് ചെയ്യുക.',
    installIosStep2: 'താഴേക്ക് സ്ക്രോൾ ചെയ്ത് "Add to Home Screen" ടാപ്പ് ചെയ്ത ശേഷം Add നൽകുക.',
    closeButton: 'അടയ്ക്കുക',
    offlineBanner: 'ഓഫ്‌ലൈൻ മോഡ് — സേവ് ചെയ്ത ഡ്യൂട്ടി പോയിന്റുകൾ ലഭ്യമാണ്; ലൈവ് മാപ്പിന് ഇന്റർനെറ്റ് ആവശ്യമാണ്.',

    // PWA Update Banner
    updateAvailableTitle: 'പുതിയ അപ്‌ഡേറ്റ് ലഭ്യമാണ്',
    updateAvailableSubtitle: 'ACG-യുടെ പുതിയ പതിപ്പ് തയ്യാറാണ്. ഏറ്റവും പുതിയ മാറ്റങ്ങൾക്കായി ഇപ്പോൾ അപ്‌ഡേറ്റ് ചെയ്യുക.',
    updateNowButton: 'ഇപ്പോൾ അപ്‌ഡേറ്റ് ചെയ്യുക',
    updateLaterButton: 'പിന്നീട്',

    // Guards Directory
    guardsTitle: 'സെക്യൂരിറ്റി ഗാർഡ് ഡയറക്ടറി',
    guardsSubtitle: 'ക്യാമ്പസ് സെക്യൂരിറ്റി ഉദ്യോഗസ്ഥരുടെ വിവരങ്ങളും ഫോൺ നമ്പറുകളും',
    guardsTotalCountBadge: (count: number) => `${count} രജിസ്റ്റർ ചെയ്ത ഗാർഡുകൾ`,
    guardsWithPhoneBadge: (count: number) => `${count} പേർക്ക് മൊബൈൽ നമ്പർ ഉണ്ട്`,
    searchGuardsPlaceholder: 'പേരോ ഫോൺ നമ്പറോ ഉപയോഗിച്ച് തിരയുക...',
    searchGuardsAria: 'ഗാർഡുകളെ പേരോ ഫോൺ നമ്പറോ ഉപയോഗിച്ച് തിരയുക',
    addGuardButton: 'ഗാർഡിനെ ചേർക്കുക',
    bulkAddButton: 'കൂട്ടമായി ചേർക്കുക',
    callButton: 'വിളിക്കുക',
    noPhoneLabel: 'ഫോൺ ഇല്ല',
    editGuardTooltip: 'ഗാർഡിന്റെ വിവരങ്ങൾ തിരുത്തുക',
    deleteGuardTooltip: 'ഗാർഡിനെ ഒഴിവാക്കുക',
    showingGuardsCount: (shown: number, total: number) => `${total} ഗാർഡുകളിൽ ${shown} എണ്ണം കാണിക്കുന്നു`,
    noGuardsFoundTitle: 'ഗാർഡുകളെ കണ്ടെത്തിയില്ല',
    noGuardsFoundDesc: 'തിരച്ചിൽ മാറ്റുകയോ പുതിയ സെക്യൂരിറ്റി ഗാർഡിനെ ചേർക്കുകയോ ചെയ്യുക.',
    clearSearchButton: 'തിരച്ചിൽ ഒഴിവാക്കുക',

    // Add / Edit Guard Modal
    addGuardModalTitle: 'സെക്യൂരിറ്റി ഗാർഡിനെ ചേർക്കുക',
    editGuardModalTitle: 'ഗാർഡിന്റെ വിവരങ്ങൾ തിരുത്തുക',
    guardFullNameLabel: 'പൂർണ്ണ നാമം *',
    guardFullNamePlaceholder: 'ഉദാ: സുരേഷ് കുമാർ പി',
    guardPhoneLabel: 'മൊബൈൽ നമ്പർ (നിർബന്ധമില്ല)',
    guardPhonePlaceholder: 'ഉദാ: 9847123456',
    guardBadgeLabel: 'ബാഡ്ജ് / ഐഡി നമ്പർ (നിർബന്ധമില്ല)',
    guardBadgePlaceholder: 'ഉദാ: ACG-081',
    saveGuardButton: 'സേവ് ചെയ്യുക',
    saveChangesButton: 'മാറ്റങ്ങൾ സേവ് ചെയ്യുക',
    guardNameRequiredError: 'ദയവായി ഗാർഡിന്റെ പൂർണ്ണ നാമം നൽകുക.',

    // Bulk Add Modal
    bulkAddModalTitle: 'ഗാർഡുകളെ കൂട്ടമായി ചേർക്കുക',
    bulkAddInstructions: 'ഓരോ വരിയിലും ഓരോ ഗാർഡിന്റെ പേര് നൽകുക. കോമയിട്ട് ഫോൺ നമ്പറും നൽകാം (ഉദാ: "സുരേഷ് കുമാർ, 9847123456").',
    bulkAddTextareaPlaceholder: 'സുരേഷ് കുമാർ പി\nരാജേന്ദ്രൻ പിള്ള, 9447102938\nവിജയൻ കെ\nരാധാകൃഷ്ണൻ എം',
    bulkAddDetectedCount: (count: number) => `${count} ഗാർഡ് നാമങ്ങൾ കണ്ടെത്തി`,
    bulkAddSubmitButton: (count: number) => `${count} ഗാർഡുകളെ ചേർക്കുക`,
    bulkAddEmptyError: 'കുറഞ്ഞത് ഒരു ഗാർഡിന്റെ പേരെങ്കിലും നൽകുക.',

    // Delete Guard Modal
    deleteGuardConfirmTitle: 'ഗാർഡിനെ ഒഴിവാക്കണോ?',
    deleteGuardConfirmMessage: (name: string) => `"${name}" എന്ന ഗാർഡിനെ ഡയറക്ടറിയിൽ നിന്ന് ഒഴിവാക്കണമെന്ന് ഉറപ്പാണോ? ഈ പ്രവർത്തനം പഴയപടിയാക്കാൻ കഴിയില്ല.`,
    deleteGuardButton: 'ഒഴിവാക്കുക',

    // Guard Types & Breakdown
    guardTypeLabel: 'ഗാർഡ് വിഭാഗം *',
    guardTypeSelectPrompt: 'വിഭാഗം തിരഞ്ഞെടുക്കുക (HR, DW, AGENCY)',
    typeHRLabel: 'HR',
    typeDWLabel: 'DW',
    typeAGENCYLabel: 'AGENCY',
    typeHRDescription: 'സ്ഥിരം ജീവനക്കാർ',
    typeDWDescription: 'ദിവസവേതനം',
    typeAGENCYDescription: 'സെക്യൂരിറ്റി ഏജൻസി',
    filterAll: 'എല്ലാം',
    categoryBreakdownTitle: 'ജീവനക്കാരുടെ വിഭാഗം തിരിച്ച്',
    countHR: (count: number) => `HR: ${count}`,
    countDW: (count: number) => `DW: ${count}`,
    countAGENCY: (count: number) => `AGENCY: ${count}`,
    countTotal: (count: number) => `ആകെ: ${count}`,
    addPhone: 'ഫോൺ ചേർക്കുക',
    bulkDefaultTypeLabel: 'ഈ ബാച്ചിനുള്ള വിഭാഗം',

    // Supabase Admin Access & Cloud Sync
    adminAccessTitle: 'അഡ്മിൻ പ്രവേശനം (സ്റ്റാഫ് വ്യൂ)',
    adminActiveTitle: 'അഡ്മിൻ മോഡ് സജീവമാണ്',
    adminSignedInAs: (email: string) =>
      email ? `${email} ആയി പ്രവേശിച്ചു` : 'ക്യാമ്പസ് സെക്യൂരിറ്റി അഡ്മിനായി പ്രവേശിച്ചു',
    staffReadOnlyNotice:
      'സ്റ്റാഫിന് എല്ലാ ഡ്യൂട്ടി പോയിന്റുകളും GPS നാവിഗേഷനും ഗാർഡ് നമ്പറുകളും കാണാം. മാറ്റങ്ങൾ വരുത്താൻ അഡ്മിൻ സൈൻ ഇൻ ആവശ്യമാണ്.',
    adminSignInButton: 'അഡ്മിൻ സൈൻ ഇൻ',
    adminSigningInButton: 'സൈൻ ഇൻ ചെയ്യുന്നു...',
    adminSignOutButton: 'സൈൻ ഔട്ട്',
    adminSignInModalTitle: 'അഡ്മിൻ സൈൻ ഇൻ',
    adminSignInModalSubtitle:
      'പങ്കിട്ട ക്യാമ്പസ് ഡാറ്റ ചേർക്കാനും തിരുത്താനും ഇല്ലാതാക്കാനും റീസ്റ്റോർ ചെയ്യാനും അംഗീകൃത അഡ്മിൻ അക്കൗണ്ട് ഉപയോഗിച്ച് പ്രവേശിക്കുക.',
    adminEmailLabel: 'അഡ്മിൻ ഇമെയിൽ',
    adminEmailPlaceholder: 'admin@example.com',
    adminPasswordLabel: 'പാസ്‌വേഡ്',
    adminPasswordPlaceholder: 'അഡ്മിൻ പാസ്‌വേഡ് നൽകുക',
    adminSignInFailed: 'അഡ്മിൻ സൈൻ ഇൻ പരാജയപ്പെട്ടു. ഇമെയിലും പാസ്‌വേഡും പരിശോധിക്കുക.',
    cloudEmptySyncHint: (points: number, guards: number) =>
      `ക്ലൗഡ് ഡാറ്റാബേസ് നിലവിൽ ശൂന്യമാണ്. ലോക്കലിലുള്ള ${points} ഡ്യൂട്ടി പോയിന്റുകളും ${guards} ഗാർഡുകളെയും Supabase-ലേക്ക് സിങ്ക് ചെയ്യുക.`,
    cloudManualSyncHint: (points: number, guards: number) =>
      `നിലവിലുള്ള ${points} ഡ്യൂട്ടി പോയിന്റുകളും ${guards} ഗാർഡുകളെയും പങ്കിട്ട Supabase ഡാറ്റാബേസിലേക്ക് അപ്‌ലോഡ് ചെയ്യുക.`,
    cloudSyncButton: 'ലോക്കൽ ഡാറ്റ ക്ലൗഡിലേക്ക് സിങ്ക് ചെയ്യുക',
    cloudSyncingButton: 'ക്ലൗഡിലേക്ക് സിങ്ക് ചെയ്യുന്നു...',
    cloudSyncSuccess: (points: number, guards: number) =>
      `${points} ഡ്യൂട്ടി പോയിന്റുകളും ${guards} ഗാർഡുകളെയും പങ്കിട്ട ക്ലൗഡ് ഡാറ്റാബേസിലേക്ക് സിങ്ക് ചെയ്തു.`,
    supabaseOfflineWriteError:
      'നിങ്ങൾ ഇപ്പോൾ ഓഫ്‌ലൈൻ ആണ്. ഇന്റർനെറ്റ് കണക്ഷൻ ലഭ്യമാകുന്നതുവരെ മാറ്റങ്ങൾ സേവ് ചെയ്യാൻ കഴിയില്ല.',
    supabaseMissingRpcError:
      'ആവശ്യമായ Supabase റീസ്റ്റോർ ഫംഗ്ഷൻ ഡാറ്റാബേസിൽ ഇതുവരെ സജ്ജമാക്കിയിട്ടില്ല. ദയവായി ആവശ്യമായ SQL പ്രവർത്തിപ്പിക്കുക.',
    supabaseAdminRequiredError:
      'ഡാറ്റ ചേർക്കാനും തിരുത്താനും ഇല്ലാതാക്കാനും റീസ്റ്റോർ ചെയ്യാനും അഡ്മിൻ സൈൻ ഇൻ ആവശ്യമാണ്.',
    supabaseDuplicatePointError:
      'ഈ നമ്പറിലോ ഐഡിയിലോ ഉള്ള ഡ്യൂട്ടി പോയിന്റ് ഇതിനകം ഡാറ്റാബേസിൽ നിലവിലുണ്ട്.',
    supabaseDuplicateRecordError:
      'ഈ വിവരം ഇതിനകം പങ്കിട്ട ഡാറ്റാബേസിൽ നിലവിലുണ്ട്.',
    supabaseGenericWriteError:
      'പങ്കിട്ട ഡാറ്റാബേസിലേക്ക് മാറ്റങ്ങൾ സേവ് ചെയ്യാനായില്ല. ദയവായി വീണ്ടും ശ്രമിക്കുക.',
    supabaseConflictError:
      'ഈ വിവരം മറ്റൊരിടത്ത് നിന്ന് പുതുക്കിയിട്ടുണ്ട്. ഏറ്റവും പുതിയ ക്ലൗഡ് ഡാറ്റ ലോഡ് ചെയ്തിരിക്കുന്നു — പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.',
  },
} as const;

export type TranslationBundle = (typeof TRANSLATIONS)[Language];

export function getTranslations(language: Language): TranslationBundle {
  return TRANSLATIONS[language];
}
