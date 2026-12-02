import PropTypes from 'prop-types';
import {
  ShoppingBagIcon,
  TagIcon,
  HashtagIcon,
  CalculatorIcon,
  CurrencyPoundIcon,
} from '@heroicons/react/24/solid';
import StableImage from './StableImage';
import { variantDisplayParts } from "../../../../../utils/variantDisplayParts";

/**
 * Products Table Component
 * Displays ordered products in a return request
 */
const ProductsTable = ({ products, getProductImageUrl, onImageClick }) => {
  if (!products || products.length === 0) {
    return <p className="text-gray-700">No products found.</p>;
  }

  return (
    <section className="mb-6 shadow-md p-4">
      <h3 className="text-2xl font-bold mb-5 flex items-center text-gray-800">
        Ordered Products
      </h3>
      <div className="overflow-x-auto">
        <table className="min-w-full table-auto">
          <thead>
            <tr className="bg-gray-100 w-full">
              <th className="px-4 py-2 text-left">
                <div className="flex items-center">
                  <ShoppingBagIcon className="text-primary w-5 h-5 mr-2" />
                  Product Name
                </div>
              </th>
              <th className="px-4 py-2 text-left">
                <div className="flex items-center">
                  <TagIcon className="text-primary w-5 h-5 mr-2" />
                  Variant Details
                </div>
              </th>
              <th className="px-4 py-2 text-left">
                <div className="flex items-center">
                  <CurrencyPoundIcon className="text-primary w-5 h-5 mr-2" />
                  Price
                </div>
              </th>
              <th className="px-4 py-2 text-left">
                <div className="flex items-center">
                  <HashtagIcon className="text-primary w-5 h-5 mr-2" />
                  Quantity
                </div>
              </th>
              <th className="px-4 py-2 text-left">
                <div className="flex items-center">
                  <CalculatorIcon className="text-primary w-5 h-5 mr-2" />
                  Total
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            {products.map((item, index) => {
              const parts = variantDisplayParts(item);

              return (
                <tr key={item?._id || index} className="border-b hover:bg-gray-50">
                  <td className="px-4 py-2">
                    <div className='flex items-center space-x-4'>
                      <StableImage
                        src={getProductImageUrl(item)}
                        alt={item.productName || 'Product'}
                        className="w-16 h-16 shrink-0 object-cover rounded-md cursor-zoom-in"
                        onClick={() => onImageClick(index)}
                      />
                      <span>{item.productName}</span>
                    </div>
                  </td>
                  <td className="px-4 py-2">
                    <div className="text-sm text-gray-500">
                      <strong>Condition:</strong> {parts.condition || 'N/A'}
                    </div>
                    <div className="text-sm text-gray-500">
                      <strong>Color:</strong> {parts.color || 'N/A'}
                    </div>
                    <div className="text-sm text-gray-500">
                      <strong>Storage:</strong> {parts.storage || 'N/A'}
                    </div>
                  </td>
                  <td className="px-4 py-2">£{item.salePrice?.toFixed(2) || '0.00'}</td>
                  <td className="px-4 py-2">{item.qty || 0}</td>
                  <td className="px-4 py-2">
                    £{((item.salePrice || 0) * (item.qty || 0)).toFixed(2)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};

ProductsTable.propTypes = {
  products: PropTypes.arrayOf(
    PropTypes.shape({
      name: PropTypes.string,
      productName: PropTypes.string,
      salePrice: PropTypes.number,
      qty: PropTypes.number,
      metaImage: PropTypes.shape({
        url: PropTypes.string,
        path: PropTypes.string,
      }),
    })
  ).isRequired,
  getProductImageUrl: PropTypes.func.isRequired,
  onImageClick: PropTypes.func.isRequired,
};

export default ProductsTable;
