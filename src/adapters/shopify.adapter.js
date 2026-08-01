const { get } = require("../core/request");

class ShopifyAdapter {
  constructor(config) {
    this.config = config;
    this.pageLimit = 250;
  }

  async getCategoryList() {
    const data = await this.getCollections();
    const collections = data?.collections || [];

    return collections
      .filter(col => {
        const count = col.products_count;
        return count === undefined || count > 0;
      })
      .map(col => ({
        name: col.title || "",
        slug: col.handle || "",
        productCount: col.products_count ?? null
      }));
  }

  async getProductsForCategory(category) {
    return this.getCollectionProducts(category.slug);
  }

  async getProductsPage(category, page) {
    const url = `${this.config.baseUrl}/collections/${category.slug}/products.json?limit=${this.pageLimit}&page=${page}`;
    const data = await get(url);
    const items = (data?.products || []).map(item => ({
      ...item,
      category: category.name || item.product_type || ""
    }));

    return {
      items,
      totalPages: null,
      currentPage: page,
      hasMore: items.length === this.pageLimit
    };
  }

  async getCollections() {
    const url = `${this.config.baseUrl}/collections.json?limit=250`;
    return get(url);
  }

  async getCollectionProducts(handle) {
    let page = 1;
    let products = [];

    while (true) {
      const pageResult = await this.getProductsPage({ slug: handle }, page);
      if (!pageResult.items.length) break;
      products.push(...pageResult.items);
      if (!pageResult.hasMore) break;
      page++;
    }

    return products;
  }

  async getProducts() {
    let page = 1;
    let allProducts = [];

    while (true) {
      const url = `${this.config.baseUrl}/products.json?limit=${this.pageLimit}&page=${page}`;
      console.log(`Fetching page ${page}`);

      const data = await get(url);
      if (!data.products || data.products.length === 0) break;

      allProducts.push(...data.products);
      console.log(`Products: ${allProducts.length}`);

      if (data.products.length < this.pageLimit) break;
      page++;
    }

    return allProducts;
  }
}

module.exports = ShopifyAdapter;
