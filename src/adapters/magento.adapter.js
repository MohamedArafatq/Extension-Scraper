const axios = require("axios");

const PRODUCT_FIELDS = `
  id
  sku
  name
  url_key
  stock_status
  categories { uid name }
  description { html }
  small_image { url }
  price_range {
    minimum_price {
      final_price { value }
      regular_price { value }
    }
  }
`;

class MagentoAdapter {
  constructor(config) {
    this.config = config;
    this.pageSize = 100;
  }

  async graphql(query) {
    const url = `${this.config.graphql}?query=${encodeURIComponent(query)}`;
    const response = await axios.get(url, { timeout: 30000 });
    return response.data;
  }

  async getCategoryList() {
    const query = `
    {
      categoryList {
        uid
        name
        url_path
        product_count
        children {
          uid
          name
          url_path
          product_count
          children {
            uid
            name
            url_path
            product_count
          }
        }
      }
    }`;

    const data = await this.graphql(query);
    const categories = [];

    function walk(nodes) {
      if (!Array.isArray(nodes)) return;
      nodes.forEach(node => {
        if (node.product_count > 0) {
          categories.push({
            name: node.name || "",
            slug: node.uid || "",
            productCount: node.product_count ?? null
          });
        }
        if (node.children?.length) walk(node.children);
      });
    }

    walk(data?.data?.categoryList || []);
    return categories;
  }

  async getProductsForCategory(category) {
    return this.getCategoryProducts(category.slug);
  }

  async getProductsPage(category, page) {
    const query = `
    {
      products(
        filter: { category_uid: { eq: "${category.slug}" } }
        pageSize: ${this.pageSize}
        currentPage: ${page}
      ) {
        total_count
        page_info { total_pages current_page }
        items { ${PRODUCT_FIELDS} }
      }
    }`;

    const data = await this.graphql(query);
    const products = data?.data?.products;
    const items = (products?.items || []).map(item => ({
      ...item,
      category: category.name || item.categories?.[0]?.name || ""
    }));
    const totalPages = products?.page_info?.total_pages || page;

    return {
      items,
      totalPages,
      currentPage: page,
      hasMore: page < totalPages && items.length > 0
    };
  }

  async getCategoryProducts(categoryUid) {
    let page = 1;
    let allProducts = [];

    while (true) {
      const pageResult = await this.getProductsPage({ slug: categoryUid }, page);
      if (!pageResult.items.length) break;
      allProducts.push(...pageResult.items);
      console.log(`Page ${page} | Products: ${allProducts.length}`);
      if (!pageResult.hasMore) break;
      page++;
    }

    return allProducts;
  }

  async getProducts() {
    let page = 1;
    let allProducts = [];
    let totalCount = 0;

    while (true) {
      console.log(`Fetching page ${page}`);

      const query = `
      {
        products(search:" " pageSize:${this.pageSize} currentPage:${page}) {
          total_count
          items { ${PRODUCT_FIELDS} }
        }
      }`;

      const data = await this.graphql(query);
      const products = data?.data?.products;
      const items = products?.items || [];
      totalCount = products?.total_count || 0;

      if (!items.length) break;

      allProducts.push(...items);
      console.log(`Products: ${allProducts.length}/${totalCount}`);

      if (allProducts.length >= totalCount) break;
      page++;
    }

    return allProducts;
  }
}

module.exports = MagentoAdapter;
