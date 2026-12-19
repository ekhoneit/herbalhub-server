// src/controllers/storeSettingController.js
const prisma = require('../utils/db');
const { successResponse, errorResponse } = require('../utils/responseHandler');

const DEFAULT_SETTINGS = {
  id: 1,
  siteTitle: 'Herbalhub',
  logo: '/herbalhub-logo.webp',
  footerLogo: '/herbalhub-logo.webp',
  favicon: '/favicon.ico',
  navbarLogoBg: false,
  footerLogoBg: false,
  primaryColor: '#0c7c40',
  secondaryColor: '#153008',
  checkDuplicateOrder: true,
  duplicateOrderWindowHours: 24,
  duplicateOrderMessage: "আপনি সম্প্রতি একটি অর্ডার করেছেন। আমাদের টিম সেটি প্রসেস করছে। অর্ডারে কোনো পরিবর্তন করতে চাইলে অনুগ্রহ করে আমাদের সাথে যোগাযোগ করুন।",
  gtmId: "",
  pixelId: "",
  pixelTestEventCode: "",
  facebookDomainVerification: ""
};

// Accepts the code alone or the whole <meta name="facebook-domain-verification" content="..." /> tag
const cleanVerificationCode = (value) => {
  const text = String(value || "").trim();
  const fromTag = /content\s*=\s*["']([^"']*)["']/i.exec(text);
  return (fromTag ? fromTag[1] : text).replace(/[^A-Za-z0-9_-]/g, "");
};

// Get Store Settings (Public for Storefront and Admin)
const getStoreSettings = async (req, res) => {
  try {
    let settings = await prisma.storeSetting.findUnique({
      where: { id: 1 }
    });

    if (!settings) {
      settings = await prisma.storeSetting.create({
        data: DEFAULT_SETTINGS
      });
    }

    return successResponse(res, 'Store settings fetched successfully', settings);
  } catch (error) {
    console.error('Get store settings error:', error);
    return errorResponse(res, 'Failed to fetch store settings', 500);
  }
};

// Update Store Settings (Admin)
const updateStoreSettings = async (req, res) => {
  try {
    const {
      siteTitle,
      logo,
      footerLogo,
      favicon,
      navbarLogoBg,
      footerLogoBg,
      primaryColor,
      secondaryColor,
      checkDuplicateOrder,
      duplicateOrderWindowHours,
      duplicateOrderMessage,
      gtmId,
      pixelId,
      pixelTestEventCode,
      facebookDomainVerification
    } = req.body;

    const dataToUpdate = {};
    if (gtmId !== undefined) dataToUpdate.gtmId = gtmId?.trim() || "";
    if (pixelId !== undefined) dataToUpdate.pixelId = pixelId?.trim() || "";
    if (pixelTestEventCode !== undefined) dataToUpdate.pixelTestEventCode = pixelTestEventCode?.trim() || "";
    if (facebookDomainVerification !== undefined) dataToUpdate.facebookDomainVerification = cleanVerificationCode(facebookDomainVerification);
    if (siteTitle !== undefined) dataToUpdate.siteTitle = siteTitle.trim() || 'Herbalhub';
    if (logo !== undefined) dataToUpdate.logo = logo || null;
    if (footerLogo !== undefined) dataToUpdate.footerLogo = footerLogo || null;
    if (favicon !== undefined) dataToUpdate.favicon = favicon || null;
    if (navbarLogoBg !== undefined) dataToUpdate.navbarLogoBg = Boolean(navbarLogoBg);
    if (footerLogoBg !== undefined) dataToUpdate.footerLogoBg = Boolean(footerLogoBg);
    if (primaryColor !== undefined) dataToUpdate.primaryColor = primaryColor || '#0c7c40';
    if (secondaryColor !== undefined) dataToUpdate.secondaryColor = secondaryColor || '#153008';
    if (checkDuplicateOrder !== undefined) dataToUpdate.checkDuplicateOrder = Boolean(checkDuplicateOrder);
    if (duplicateOrderWindowHours !== undefined) dataToUpdate.duplicateOrderWindowHours = Math.max(1, parseInt(duplicateOrderWindowHours) || 24);
    if (duplicateOrderMessage !== undefined) dataToUpdate.duplicateOrderMessage = duplicateOrderMessage?.trim() || null;

    const updated = await prisma.storeSetting.upsert({
      where: { id: 1 },
      create: {
        id: 1,
        ...DEFAULT_SETTINGS,
        ...dataToUpdate
      },
      update: dataToUpdate
    });

    return successResponse(res, 'Store settings updated successfully', updated);
  } catch (error) {
    console.error('Update store settings error:', error);
    return errorResponse(res, error.message || 'Failed to update store settings', 500);
  }
};

module.exports = {
  getStoreSettings,
  updateStoreSettings
};
