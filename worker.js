/**
 * Bing 图片聚合器 - Cloudflare Workers
 * 从 Bing 每日图片 API 获取当前图片数据并合并图片数据
 */

export default {
  async fetch(request) {
    try {
      // 解析请求 URL 以获取路径
      const url = new URL(request.url);

      // 仅处理 /bing-hp 路径的请求，其他路径返回原始内容
      if (url.pathname !== '/bing-hp') {
        // 转发请求到原始服务器
        return fetch(request);
      }

      // 提取 mkt 参数，未提供时默认为 zh-CN
      const mkt = url.searchParams.get('mkt') || 'zh-CN';

      // 定义两个带有动态 mkt 参数的 API URL
      const url1 = `https://www.bing.com/HPImageArchive.aspx?format=js&idx=-1&n=8&mkt=${mkt}`;
      const url2 = `https://www.bing.com/HPImageArchive.aspx?format=js&idx=7&n=8&mkt=${mkt}`;

      // 并行从两个 URL 获取数据
      const [response1, response2] = await Promise.all([
        fetch(url1),
        fetch(url2)
      ]);

      // 检查响应是否成功
      if (!response1.ok || !response2.ok) {
        throw new Error(`API request failed: ${response1.status} ${response2.status}`);
      }

      // 解析 JSON 响应
      const data1 = await response1.json();
      const data2 = await response2.json();

      // 合并图片数组
      const mergedImages = [...(data1.images || []), ...(data2.images || [])];

      // 基于 URL 创建唯一的图片集合，避免重复
      const uniqueImages = Array.from(
        new Map(mergedImages.map(img => [`${img.urlbase}${img.enddate}`, img])).values()
      ).map(img => {
        // 根据 mkt 值动态设置域名
        const domain = mkt === 'zh-CN' ? 'cn.bing.com' : 'www.bing.com';
        return {
          ...img,
          uhdurl: `https://${domain}${img.urlbase}_UHD.jpg`,
          whurl: `https://${domain}${img.urlbase}_UHD.jpg&w=3840&h=2160&rs=1&c=1`,
        };
      }).sort((a, b) => {
        // 按 enddate 降序排序（从最新到最旧）
        return b.enddate.localeCompare(a.enddate);
      });

      // 创建合并后的响应对象
      const mergedResponse = {
        images: uniqueImages,
        totalImages: uniqueImages.length,
        mkt: mkt,
        sourceUrls: [url1, url2],
        timestamp: Date.now()
      };

      // 返回格式化的合并 JSON 响应
      return new Response(JSON.stringify(mergedResponse, null, 2), {
        headers: {
          'Content-Type': 'application/json;charset=UTF-8',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': '*',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': '86400'
        }
      });

    } catch (error) {
      // 记录错误
      console.error({ message: 'Error processing request', error: error.message });

      // 返回格式化的错误响应
      return new Response(JSON.stringify({
        error: error.message,
        timestamp: Date.now()
      }, null, 2), {
        status: 500,
        headers: {
          'Content-Type': 'application/json;charset=UTF-8'
        }
      });
    }
  }
};