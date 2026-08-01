const ShopifyAdapter =
  require("../adapters/shopify.adapter");

const MagentoAdapter =
  require("../adapters/magento.adapter");

const KemittAdapter =
  require("../adapters/kemitt.adapter");

const HomzmartAdapter =
  require("../adapters/homzmart.adapter");

function createScraper(
  config
) {

  switch (
    config.platform
  ) {

    case "shopify":

      return new ShopifyAdapter(
        config
      );

    case "kemitt":

      return new KemittAdapter(
        config
      );

    case "homzmart":

    case "api":

      return new HomzmartAdapter(
        config
      );

    case "magento":

      return new MagentoAdapter(
        config
      );

    default:

      throw new Error(
        `Unsupported platform: ${config.platform}`
      );

  }

}

module.exports = {
  createScraper
};