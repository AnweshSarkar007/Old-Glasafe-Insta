# 02 CURRENT BEHAVIOUR

Historical static route inventory from baseline 6dda7a7. Its line numbers and "Map to 09 or retire" dispositions are not a current action list. Current behavior is in `09-API-CONTRACTS.md`, `22-IMPLEMENTATION-PROGRESS.md` and `24-DATA-TRANSFER-MAP.md`: legacy Creator mutation routes return HTTP 410 (except the metrics compatibility alias, which writes normalized profile metrics), legacy tables are read-only backups, and operational Creator writes use normalized APIs. Do not use this baseline table as evidence of current runtime reachability.

## Express declarations

| Line | Method and path | Declared middleware | Disposition |
|---|---|---|---|
| 295 | GET /api/creator-team-members | requireAuth, requireInstagramCreatorViewAccess | Reconcile with 09 |
| 378 | GET /api/creator-profiles | requireAuth, requireInstagramCreatorViewAccess | Reconcile with 09 |
| 384 | GET /api/creator-works | requireAuth, requireInstagramCreatorViewAccess | Reconcile with 09 |
| 390 | GET /api/creator-works/founder-decisions | requireAuth, requireAdminFounderDashboardAccess | Reconcile with 09 |
| 396 | PATCH /api/creator-works/:id/founder-decision | requireAuth, requireAdminFounderDashboardAccess, requireCreatorWriteOrigin | Reconcile with 09 |
| 403 | PATCH /api/creator-works/:id/team-response | requireAuth, requireInstagramCreatorNegotiationAccess, requireCreatorWriteOrigin | Reconcile with 09 |
| 410 | PATCH /api/creator-works/:id/assignment | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | Reconcile with 09 |
| 417 | GET /api/creator-works/:id/history | requireAuth, requireInstagramCreatorViewOrFounderAccess | Reconcile with 09 |
| 424 | GET /api/creator-works/:id | requireAuth, requireInstagramCreatorViewOrFounderAccess | Reconcile with 09 |
| 431 | POST /api/creator-profiles | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | Reconcile with 09 |
| 438 | PATCH /api/creator-profiles/:id | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | Reconcile with 09 |
| 445 | GET /api/creator-profiles/:id | requireAuth, requireInstagramCreatorViewAccess | Reconcile with 09 |
| 452 | GET /api/creator-profiles/:id/works | requireAuth, requireInstagramCreatorViewAccess | Reconcile with 09 |
| 459 | GET /api/creator-profiles/:id/followups | requireAuth, requireInstagramCreatorViewAccess | Reconcile with 09 |
| 465 | POST /api/creator-profiles/:id/followups | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | Reconcile with 09 |
| 472 | DELETE /api/creator-profiles/:id/followups/:followupId | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | Reconcile with 09 |
| 479 | POST /api/creator-profiles/:id/works | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | Reconcile with 09 |
| 486 | GET /api/influencers | requireAuth, requireInstagramCreatorViewAccess | Map to 09 or retire after caller check |
| 493 | GET /api/influencers/products | requireAuth, requireInstagramCreatorViewAccess | Map to 09 or retire after caller check |
| 500 | GET /api/influencers/followup-summaries | requireAuth, requireInstagramCreatorViewAccess | Map to 09 or retire after caller check |
| 508 | GET /api/influencers/metrics | requireAuth, requireAdminFounderDashboardAccess | Map to 09 or retire after caller check |
| 515 | GET /api/influencers/metrics/availability | requireAuth, requireInstagramCreatorViewAccess | Map to 09 or retire after caller check |
| 522 | GET /api/influencers/accepted-details/availability | requireAuth, requireInstagramCreatorViewAccess | Map to 09 or retire after caller check |
| 529 | GET /api/influencers/quotation-status/availability | requireAuth, requireAdminFounderDashboardAccess | Map to 09 or retire after caller check |
| 536 | GET /api/influencers/founder-price/availability | requireAuth, requireAdminFounderDashboardAccess | Map to 09 or retire after caller check |
| 543 | GET /api/influencers/team-negotiations/availability | requireAuth, requireInstagramCreatorViewAccess | Map to 09 or retire after caller check |
| 550 | GET /api/influencers/team-negotiations | requireAuth, requireInstagramCreatorViewAccess | Map to 09 or retire after caller check |
| 557 | GET /api/influencers/founder-approval-count | requireAuth, requireAdminFounderDashboardAccess | Remove |
| 564 | GET /api/influencers/ad-rights-approvals | requireAuth, requireAdminFounderDashboardAccess | Map to 09 or retire after caller check |
| 569 | POST /api/influencers/:id/ad-rights-approvals | requireAuth, requireInstagramCreatorPaymentAccess, requireCreatorWriteOrigin | Map to 09 or retire after caller check |
| 574 | PATCH /api/influencers/:id/ad-rights | requireAuth, requireInstagramCreatorPaymentAccess, requireCreatorWriteOrigin | Map to 09 or retire after caller check |
| 620 | PATCH /api/influencers/:id/ad-rights-approvals/:entryId | requireAuth, requireAdminFounderDashboardAccess, requireCreatorWriteOrigin | Map to 09 or retire after caller check |
| 625 | PATCH /api/influencers/:id/followups/:followupId/team-response | requireAuth, requireInstagramCreatorNegotiationAccess, requireCreatorWriteOrigin | Map to 09 or retire after caller check |
| 632 | GET /api/influencers/lookup | requireAuth, requireInstagramCreatorViewAccess | Map to 09 or retire after caller check |
| 639 | GET /api/influencers/history | requireAuth, requireInstagramCreatorViewAccess | Map to 09 or retire after caller check |
| 646 | GET /api/influencers/:id | requireAuth, requireInstagramCreatorViewAccess | Map to 09 or retire after caller check |
| 653 | POST /api/influencers | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | Map to 09 or retire after caller check |
| 660 | PATCH /api/influencers/:id | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | Map to 09 or retire after caller check |
| 667 | PATCH /api/influencers/:id/approach | requireAuth, requireInstagramCreatorApproachAccess, requireCreatorWriteOrigin | Map to 09 or retire after caller check |
| 714 | PATCH /api/influencers/:id/negotiation | requireAuth, requireInstagramCreatorNegotiationAccess, requireCreatorWriteOrigin | Map to 09 or retire after caller check |
| 721 | PATCH /api/influencers/:id/negotiation/rejection | requireAuth, requireInstagramCreatorNegotiationAccess, requireCreatorWriteOrigin | Map to 09 or retire after caller check |
| 728 | PATCH /api/influencers/:id/negotiation/founder-confirmation | requireAuth, requireAdminFounderDashboardAccess, requireCreatorWriteOrigin | Map to 09 or retire after caller check |
| 735 | PATCH /api/influencers/:id/negotiation/founder-rejection | requireAuth, requireAdminFounderDashboardAccess, requireCreatorWriteOrigin | Map to 09 or retire after caller check |
| 742 | PATCH /api/influencers/:id/execution | requireAuth, requireInstagramCreatorExecutionAccess, requireCreatorWriteOrigin | Map to 09 or retire after caller check |
| 799 | PATCH /api/influencers/:id/payment | requireAuth, requireInstagramCreatorPaymentAccess, requireCreatorWriteOrigin | Map to 09 or retire after caller check |
| 860 | POST /api/influencers/:id/payment-done | requireAuth, requireInstagramCreatorPaymentAccess, requireCreatorWriteOrigin | Map to 09 or retire after caller check |
| 868 | GET /api/influencers/:id/ad-rights-invoices/:entryId | requireAuth, requireInstagramCreatorViewAccess | Map to 09 or retire after caller check |
| 879 | GET /api/influencers/:id/payment-documents/:documentType | requireAuth, requireInstagramCreatorViewAccess | Map to 09 or retire after caller check |
| 890 | GET /api/influencers/:id/execution-contract | requireAuth, requireInstagramCreatorViewAccess | Map to 09 or retire after caller check |
| 901 | GET /api/influencers/:id/approach-communication/:fileId | requireAuth, requireInstagramCreatorViewAccess | Map to 09 or retire after caller check |
| 912 | DELETE /api/influencers/:id | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | Map to 09 or retire after caller check |
| 919 | PATCH /api/influencers/:id/metrics | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | Map to 09 or retire after caller check |
| 926 | PATCH /api/influencers/:id/accepted-details | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | Map to 09 or retire after caller check |
| 933 | PATCH /api/influencers/:id/quotation-status | requireAuth, requireInstagramCreatorDecisionAccess, requireCreatorWriteOrigin | Map to 09 or retire after caller check |
| 940 | PATCH /api/influencers/:id/followups/:followupId/founder-price | requireAuth, requireAdminFounderDashboardAccess, requireCreatorWriteOrigin | Map to 09 or retire after caller check |
| 947 | GET /api/influencers/:id/followups | requireAuth, requireInstagramCreatorViewAccess | Map to 09 or retire after caller check |
| 954 | POST /api/influencers/:id/followups | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | Map to 09 or retire after caller check |
| 961 | DELETE /api/influencers/:id/followups/:followupId | requireAuth, requireInstagramCreatorEditAccess, requireCreatorWriteOrigin | Map to 09 or retire after caller check |
| 1197 | GET /influencer-followup.html | requirePageAuth, requirePagePermission | Keep page |

## Source navigation

### Static controls with IDs in frontend/influencer-followup.html

```text
956:<button heroAddCreatorBtn
957:<button createWorkTabBtn
958:<button newCreatorDashboardBtn
959:<button creatorDirectoryTab
960:<button acceptedDealsBtn
965:<button addCreatorFromListBtn
970:<input creatorProfilesSearch
971:<select creatorProfilesTeamFilter
972:<select creatorProfilesCategoryFilter
973:<input creatorProfilesRateFilter
974:<button exportCreatorProfilesCsvBtn
978:<button creatorProfilesPrevious
978:<button creatorProfilesNext
982:<button refreshFounderDecisionQueueBtn
986:<button reviewFounderApprovalsBtn
986:<input splitCreatorSearch
986:<select splitCreatorTeamFilter
986:<select splitCreatorRelationshipFilter
986:<select splitCreatorWorkFilter
986:<button refreshCreatorDashboardBtn
986:<button newCreatorDashboardMore
989:<button openCreateWorkBtn
989:<button ongoingDealsBtn
990:<form createWorkForm
990:<select createWorkCreator
990:<input createWorkName
990:<textarea createWorkBrief
990:<button saveCreateWorkBtn
990:<button cancelCreateWorkBtn
991:<button refreshCreatorWorkListBtn
991:<input creatorWorkSearch
991:<select creatorWorkStatusFilter
991:<select creatorWorkAssigneeFilter
991:<input creatorWorkDateFrom
991:<input creatorWorkDateTo
991:<button exportCreatorWorksCsvBtn
991:<button creatorWorkListMore
997:<form creatorSearchForm
998:<input creatorSearch
1003:<select creatorTeamFilter
1008:<select creatorWorkflowFilter
1015:<select creatorCategoryFilter
1018:<select creatorStatusFilter
1026:<button exportCreatorsCsvBtn
1038:<button creatorListSummaryPrevious
1038:<button creatorListSummaryMore
1044:<button closeOngoingDealsBtn
1060:<button closeAcceptedDealsBtn
1075:<button partnershipDashboardTab
1090:<button teamNegotiationsRefreshBtn
1110:<button addCreatorBtn
1118:<button loadMoreCreatorsBtn
1136:<button partnershipRefreshBtn
1160:<button closeCreatorBtn
1162:<form creatorForm
1164:<select assignedTeamMemberId
1165:<input name
1166:<input instagramProfileUrl
1167:<input instagramUsername
1168:<button loadExistingCreatorBtn
1169:<input creatorTeam
1170:<input contactNumber
1171:<input email
1172:<input managerContactNumber
1173:<input managerEmail
1174:<input city
1175:<select contentCategories
1175:<input customContentCategory
1176:<select contentLanguage
1176:<input customContentLanguage
1177:<select previouslyWorked
1180:<input followersCount
1181:<input highestReelViews
1182:<input audienceLocation
1185:<input topicDiscussed
1186:<input quotedPrice
1187:<textarea discussionNotes
1188:<input contactedAt
1189:<input nextFollowupAt
1190:<select followupStatus
1194:<button deleteCreatorBtn
1194:<button cancelCreatorBtn
1194:<button reviewCreatorBtn
1194:<button saveCreatorBtn
1197:<dialog creatorHistoryDialog
1198:<button closeCreatorHistoryBtn
1201:<dialog approachDialog
1202:<button approachPrevBtn
1202:<button approachNextBtn
1202:<button closeApproachBtn
1203:<form approachForm
1205:<textarea approachConceptIdea
1206:<input approachConceptLink
1207:<input approachScriptLink
1208:<textarea approachRemarks
1209:<input approachDate
1210:<select approachVia
1218:<input approachCommunicationFiles
1228:<button addApproachVideoBtn
1229:<button addApproachAdRightsBtn
1238:<button cancelApproachBtn
1238:<button saveApproachBtn
1240:<dialog creatorDetailsDialog
1241:<button closeCreatorDetailsBtn
1244:<dialog negotiationDialog
1245:<button negotiationPrevBtn
1245:<button negotiationNextBtn
1245:<button closeNegotiationBtn
1246:<form negotiationForm
1250:<input negotiationFirstQuote
1251:<input negotiationHighestClosingRate
1253:<input negotiationNegotiatedRate
1256:<button negotiationProceedBtn
1256:<button negotiationHigherBtn
1256:<button sendRequestToAnshulBtn
1256:<button renegotiateBtn
1268:<textarea negotiationRejectionReason
1270:<button cancelNegotiationRejectBtn
1270:<button confirmNegotiationRejectBtn
1272:<button rejectNegotiationBtn
1275:<dialog paymentDialog
1276:<button executionPrevBtn
1276:<button executionNextBtn
1276:<button closePaymentBtn
1277:<form paymentForm
1279:<input paymentNegotiationClosedAt
1280:<input paymentContractUpload
1280:<button executionContractPreview
1281:<button addPaymentProductBtn
1283:<input paymentTrackingLink
1284:<input paymentDispatchDate
1285:<input paymentProductReachedDate
1288:<input paymentExecutionLink
1289:<input paymentExecutionDate
1293:<input paymentProductCost
1294:<input paymentCreatorCost
1295:<input paymentDeliveryCost
1296:<input paymentTotalCost
1299:<input paymentAdvanceAmount
1300:<input paymentRemainingAmount
1304:<button cancelPaymentBtn
1304:<button savePaymentBtn
1307:<dialog creatorPaymentDialog
1308:<button paymentPrevBtn
1308:<button paymentNextBtn
1308:<button closeCreatorPaymentBtn
1309:<form creatorPaymentForm
1311:<button paymentContractPreview
1312:<input paymentContractDate
1315:<input creatorPaymentTerms
1316:<input creatorPaymentQuotation
1317:<input creatorUnpaidDate
1318:<input creatorUnpaidAmount
1319:<input creatorInvoiceUpload
1319:<button paymentInvoicePreview
1319:<button invoiceSavedBtn
1319:<button markPaymentDoneBtn
1322:<button cancelCreatorPaymentBtn
1322:<button saveCreatorPaymentBtn
1325:<dialog creatorAdRightsDialog
1326:<button closeCreatorAdRightsBtn
1327:<form creatorAdRightsForm
1328:<button addCreatorAdRightsDialogBtn
1331:<button cancelCreatorAdRightsBtn
1331:<button saveCreatorAdRightsBtn
1334:<dialog creatorAdRightsHistoryDialog
1335:<button closeCreatorAdRightsHistoryBtn
1338:<dialog followupDialog
1339:<button closeFollowupBtn
1340:<form followupForm
1341:<input newTopicDiscussed
1342:<input newQuotedPrice
1343:<textarea newDiscussionNotes
1344:<input newContactedAt
1345:<input newNextFollowupAt
1346:<select newFollowupStatus
1349:<button cancelFollowupBtn
1349:<button saveFollowupBtn
1351:<dialog metricsDialog
1352:<button closeMetricsBtn
1353:<form metricsForm
1354:<input editTotalAmountSpent
1355:<input editAdsRunningCurrently
1358:<button cancelMetricsBtn
1358:<button saveMetricsBtn
4121:<input id="creatorAdRightsRate-$
4121:<input id="creatorAdRightsMonths-$
4121:<input id="creatorAdRightsTotal-$
4121:<input id="creatorAdRightsInvoice-$
```

### Named frontend functions including dynamic renderers

```text
1403: creatorStageAccess
1414: creatorStageAccessLabel
1494: updateTopicRequirement
1498: addPreviewRow
1507: renderCreatorPreview
1533: reviewDraft
1542: instagramUsernameFromProfileUrl
1556: updateInstagramProfileValidity
1567: syncInstagramUsernameFromProfileUrl
1576: clearExistingCreatorMatch
1586: lookupExistingCreator
1629: loadExistingCreatorDetails
1638: scheduleExistingCreatorLookup
1643: updateContentLanguageField
1651: updateContentCategoryField
1659: contentCategoryValue
1665: contentLanguageValue
1671: setCreatorTeam
1678: dateInputTimestamp
1687: followupData
1699: creatorData
1722: removeEditQuery
1729: setCreatorDialogMode
1750: fillCreatorForm
1784: openCreatorForEdit
1811: closeCreatorDialog
1821: setError
1826: saveCreator
1880: addCardLine
1889: countText
1894: quotedPriceText
1901: creatorInstagramUrl
1908: setFollowupHistoryVisibility
1919: showFollowups
2005: refreshVisibleFollowupHistory
2014: renderCreator
2111: creatorSearchQuery
2115: creatorListFilterValue
2119: creatorContentCategories
2126: creatorMatchesCategoryFilter
2131: refreshCreatorCategoryFilterOptions
2146: creatorListHasActiveFilters
2151: creatorHasMadePayment
2155: creatorHasOngoingDeal
2160: creatorIsRejected
2165: creatorDecisionAccepted
2173: creatorDecisionCell
2218: creatorMatchesStatusFilter
2228: creatorMatchesListFilters
2236: creatorListSummaryCreators
2266: creatorCsvValue
2272: creatorCsvDate
2276: creatorCsvBoolean
2280: creatorCsvDecisionStatus
2286: creatorCsvRows
2313: downloadCreatorCsv
2331: creatorTeamValue
2335: creatorMatchesSearch
2344: defaultCreatorEmptyHint
2350: updateCreatorListPresentation
2382: searchCreators
2404: scheduleCreatorSearch
2410: setCreatorDirectoryOpen
2447: creatorSavedAt
2454: creatorWorkflowFor
2497: creatorStageComplete
2501: creatorStageFilterComplete
2511: creatorCurrentWorkflowStage
2519: creatorLatestWorkStatus
2531: creatorAdvanceTermsLine
2539: creatorPaymentDetailsComplete
2543: creatorPaymentDetailsSaved
2547: workflowDialogCreator
2555: workflowNavigationState
2565: setWorkflowNavigation
2584: navigateCreatorWorkflow
2601: formatWorkflowSavedAt
2612: createCreatorWorkflowStatusButton
2682: normalizeApproachQuote
2692: readApproachQuote
2707: approachQuoteNumber
2712: approachQuoteMoney
2716: approachAdRightsLineTotal
2722: appendApproachQuoteTotal
2745: renderApproachQuoteTotals
2765: createApproachQuoteInput
2779: renderApproachQuoteRows
2859: addApproachVideoRow
2865: addApproachAdRightsRow
2871: formatCommunicationFileSize
2879: communicationFileDisplayName
2883: renderApproachCommunicationFiles
2921: openApproachCommunicationFile
2941: stageApproachCommunicationFiles
2954: wireApproachCommunicationDropzone
2981: openApproachDialog
3009: openCreatorDetailsDialog
3024: setApproachDialogReadOnly
3039: closeApproachDialog
3051: saveApproach
3138: approachQuoteTotalsFor
3152: firstQuoteForNegotiation
3160: currentCreatorQuotationLimit
3168: negotiationMoney
3172: updateNegotiationDecisionButtons
3205: openNegotiationDialog
3242: closeNegotiationDialog
3259: showNegotiationEscalationActions
3266: renegotiate
3294: quotationRoundLabel
3301: normalizeQuotationRounds
3323: negotiationSavePayload
3340: persistNegotiation
3355: updateQuotationRoundActions
3396: renderQuotationRounds
3464: openQuotationRoundsDialog
3477: setNegotiationDialogReadOnly
3498: updateNegotiationRejectButton
3503: rejectNegotiation
3548: closeQuotationRoundsDialog
3553: addQuotationRound
3582: acceptQuotationRound
3635: sendQuotationToAnshul
3673: paymentDateDisplay
3683: mergeSavedCreatorFinancials
3690: updatePaymentTotals
3700: normalizePaymentProductItems
3712: readPaymentProductRows
3719: updatePaymentProductQuantitySummary
3730: renderPaymentProductRows
3791: loadDispatchProducts
3818: populatePaymentForm
3859: setExecutionDialogReadOnly
3872: openPaymentDialog
3888: openPaymentsWorkspace
3897: addPaymentProduct
3904: savePaymentForm
3988: closePaymentDialog
3992: storedPaymentFileName
3996: creatorContractPath
4000: paymentDocumentPreviewFields
4006: storedCreatorDocumentUrl
4013: paymentDocumentExtension
4018: paymentDocumentIsImage
4022: clearPaymentDocumentPreview
4032: showPaymentDocumentPreview
4056: openCreatorDocument
4081: formatPaymentAdRightsTotal
4089: parsePaymentAdRights
4099: paymentAdRightsRows
4103: paymentAdRightsRowFields
4114: createPaymentAdRightsRow
4126: updatePaymentAdRightsInvoiceState
4139: savedPaymentAdRightsEntries
4155: paymentAdRightsValueKey
4163: paymentAdRightsApprovalForEntry
4173: renderPaymentAdRightsRows
4202: showAdRightsInvoiceLink
4217: storedAdRightsInvoiceUrl
4221: openAdRightsInvoice
4241: addPaymentAdRightsRow
4251: readPaymentAdRightsRows
4259: paymentAdRightsString
4263: updatePaymentAdRightsTotal
4291: adRightsRowsAcrossWorks
4300: creatorWorkAdRightsLabel
4304: updateCreatorAdRightsHistoryBadges
4324: openCreatorAdRightsHistory
4352: syncCreatorAdRightsHistory
4364: openCreatorAdRightsDialog
4406: saveCreatorAdRightsDraft
4461: requestPaymentAdRightsApproval
4491: setCreatorPaymentFormReadOnly
4503: openCreatorPaymentDialog
4586: saveCreatorPaymentDraft
4644: markCreatorPaymentDone
4667: saveNegotiation
4719: creatorFormsPrintEscape
4728: creatorFormsPrintDisplay
4732: creatorFormsPrintMoney
4737: creatorFormsPrintDate
4743: creatorFormsPrintField
4747: creatorFormsPrintStatus
4751: creatorFormsPrintTable
4759: creatorFormsPrintQuote
4781: creatorFormsPrintWorkflowSection
4785: creatorFormsPrintFollowups
4797: creatorFormsPrintHtml
4828: openCreatorFormsPrintPreview
4858: historyMoney
4863: historyDate
4871: creatorWorkHistoryTitle
4883: historyAdRightsText
4887: appendHistorySummaryCard
4898: renderCreatorHistory
4965: creatorHistoryForWorkflowFilter
4987: loadCreatorHistory
5008: openCreatorHistory
5019: renderCreatorListSummary
5133: updateCreatorRelationshipStatus
5153: creatorHasPaidAdRights
5165: founderQuoteTotalsFor
5181: keepCreatorInfoTooltipInViewport
5200: wireCreatorInfoTooltip
5208: appendFirstQuoteCell
5256: renderDealTable
5344: setFounderApprovalNotification
5370: hydrateFounderApprovalQuoteDetails
5381: refreshFounderApprovalNotification
5395: renderOngoingDeals
5400: renderAcceptedDeals
5404: renderNegotiationHistoryTooltip
5442: setOngoingDealsOpen
5484: setAcceptedDealsOpen
5501: setTeamDashboardTab
5529: loadCreators
5576: loadCreatorListPage
5581: loadAllCreatorListPages
5623: partnershipDate
5630: partnershipDateInput
5640: partnershipMoney
5645: creatorHasFollowup
5649: creatorQuotationStatus
5654: creatorQuotationLabel
5658: latestPartnershipFollowup
5662: creatorActivityTime
5670: sortCreatorsByActivity
5677: appendPartnershipCell
5686: appendInstagramCell
5705: closeCreatorContactMenus
5714: appendContactDetail
5726: appendCreatorListActions
5762: appendAcceptedValueCell
5773: appendAcceptedReadOnlyCells
5782: acceptedDetailsInput
5794: saveAcceptedDetails
5813: appendAcceptedEditableCells
5843: renderMarketingDashboard
5849: renderTeamNegotiationHistory
5869: renderTeamNegotiationHeader
5889: renderTeamNegotiations
5984: loadTeamNegotiations
6008: respondToFounderOffer
6035: makePartnershipAction
6044: renderPartnershipMetrics
6054: renderPartnershipHeader
6067: syncPartnershipTabs
6084: priceHistoryForFollowup
6099: appendPartnershipFollowups
6150: appendPartnershipPriceHistory
6194: appendPartnershipDetail
6220: renderPartnershipDashboard
6362: primePartnershipFollowups
6387: loadPartnershipDashboard
6420: togglePartnershipDetail
6448: updateCreatorQuotationStatus
6477: updateCreatorDecisionStatus
6514: confirmWorkflowNegotiation
6542: rejectWorkflowNegotiation
6575: saveFounderPrice
6607: deleteCreator
6632: deleteFollowup
6648: invalidatePartnershipDashboard
6657: setWorkspaceTab
6673: saveFollowup
6713: saveMetrics
6744: addTeamOption
6752: fetchSplitCreatorProfiles
6793: creatorRelationshipLabel
6799: creatorWorkStatusLabel
6803: creatorFounderDecisionLabel
6814: creatorDashboardStatusSummary
6835: refreshCreatorWorkDetail
6839: upsertSplitCreatorProfile
6847: patchCreatorWorkDirectory
6884: invalidateCreatorWorkHistoryCache
6888: renderCreatorProfilesList
6958: downloadCreatorProfilesCsv
7001: renderSplitCreatorDashboard
7057: renderSplitCreatorWorkHistory
7301: creatorHistoryDialogTitle
7306: openSplitCreatorWorkHistory
7333: renderFounderDecisionQueue
7388: loadFounderDecisionQueue
7402: loadFounderAdRightsApprovals
7462: submitFounderWorkDecision
7502: submitCreatorWorkTeamResponse
7528: loadSplitCreatorDashboard
7535: fetchCreatorWorkDirectoryFallback
7557: renderCreatorWorkDirectoryFallback
7572: loadCreatorWorkDirectory
7627: creatorWorkCurrentStatusKey
7636: creatorWorkCurrentStatusLabel
7653: creatorWorkMatchesFilters
7673: isCreatorWorkAssignee
7678: ensureAllCreatorWorkDirectoryRows
7725: handleCreatorWorkFilterChange
7735: renderCreatorWorkDirectory
7834: saveCreatorWorkAssignment
7859: fetchDetailedCreatorWorksForExport
7880: creatorWorkCsvCell
7887: downloadCreatorWorksCsv
7932: openCreatorWorkDetails
7970: loadCreatorProfilesList
7995: handleCreatorProfilesFilterChange
8021: loadSplitCreatorFollowups
8049: showCreatorMainTab
8080: setCreateWorkFormOpen
8089: submitCreateWork
8148: loadTeam
8242: openAddCreatorDialog
```

### Backend services in backend/services/influencerCore.js

```text
22: objectInput
29: text
41: exactInteger
50: exactDecimal
59: runningAds
69: creatorTeam
81: optionalTime
98: normalizeProfile
145: normalizeFollowup
160: dateOnly
173: httpUrl
182: limitedWords
191: approachChannel
198: quoteLineTotal
205: quoteMoney
210: moneyCents
217: formatMoneyString
223: normalizePaymentAdRights
256: normalizeApproachQuote
300: normalizeApproach
317: normalizeApproachCommunicationFiles
332: normalizeCreatorWorkflowNegotiation
424: creatorId
429: quotationStatus
437: priceHistory
448: seedPriceHistory
457: appendPriceHistory
465: latestPriceHistoryEntry
470: pageOptions
479: creatorWorkStatus
491: checkDb
538: createCreator
566: createCreatorProfile
608: updateCreatorProfile
649: listCreatorProfiles
739: getCreatorProfile
746: createCreatorWork
762: reassignCreatorWork
785: isEligibleCreatorWorkAssignee
790: listCreatorWorks
814: listCreatorWorkDirectory
876: listCreatorFounderDecisionQueue
926: decideCreatorWork
1013: respondToCreatorWorkOffer
1053: getCreatorWork
1099: getCreatorWorkHistory
1208: listCreatorProfileFollowups
1248: addCreatorProfileFollowup
1263: deleteCreatorProfileFollowup
1273: listCreators
1291: listDispatchProducts
1306: addCreatorAssigneeNames
1321: addCreatorPaymentHistory
1343: getCreator
1350: findCreatorByInstagramUsername
1363: paymentAdRightsTotal
1370: creatorHistoryVideoCount
1374: creatorHistoryVideoAmount
1386: creatorHistoryNegotiatedAmount
1395: getCreatorHistory
1440: updateCreator
1471: saveCreatorAttachmentRow
1486: updateCreatorApproach
1508: updateCreatorWorkflowNegotiation
1542: confirmCreatorWorkflowNegotiation
1596: rejectCreatorWorkflowNegotiation
1633: rejectCreatorNegotiation
1673: normalizeCreatorExecution
1720: normalizeCreatorPayment
1734: updateCreatorExecution
1758: paymentJson
1763: prepareAdRightsInvoices
1861: updateCreatorPayment
1910: updateCreatorAdRights
1954: getCreatorAdRightsInvoice
1964: requestAdRightsApproval
1997: listAdRightsApprovals
2004: decideAdRightsApproval
2023: getCreatorPaymentDocumentPath
2040: markCreatorPaymentDone
2052: getCreatorExecutionContractPath
2063: getCreatorApproachCommunicationFilePath
2078: getFounderApprovalCount
2091: deleteCreator
2097: getCreatorMetrics
2102: updateCreatorMetrics
2118: normalizeAcceptedDetails
2136: acceptedDetailsAvailable
2143: updateAcceptedCreatorDetails
2155: quotationStatusAvailable
2160: updateCreatorQuotationStatus
2197: founderPriceAvailable
2202: teamNegotiationAvailable
2209: updateFollowupFounderPrice
2233: listTeamNegotiations
2258: respondToFounderOffer
2314: listFollowups
2321: listLatestFollowupSummaries
2351: addFollowup
2365: deleteFollowup
```

### Related SQL and tests

```text
backend/test\influencerWorkflow.test.js
backend/test\influencerTables.test.js
backend/test\influencerFrontend.test.js
backend/test\influencerCore.test.js
backend/test\influencerApi.test.js
backend/test\influencerAdRightsApi.test.js
backend/test\influencerAdRights.test.js
backend/sql\creator_founder_decision_workflow.sql
backend/sql\creator_approach_instagram_channel.sql
backend/sql\creator_ad_rights_approval.sql
backend/sql\creator_accepted_details_columns.sql
backend/sql\create_influencer_tables.sql
backend/sql\add_creator_relationship_status.sql
backend/sql\delete_influencer_with_followups.sql
backend/sql\creator_work_numbers_latest_founder_queue.sql
backend/sql\creator_work_assignment_indexes.sql
backend/sql\creator_work_assignment_history.sql
backend/sql\creator_profiles_and_works.sql
backend/sql\creator_payment_status_semantics.sql
backend/sql\creator_payment_done.sql
backend/sql\creator_negotiation_round_history.sql
backend/sql\creator_negotiation_founder_request_only.sql
backend/sql\repair_creator_negotiation_history_trigger.sql
```
