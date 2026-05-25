百度优选省心选商品
提供百度优选商品查询、下单、售后等能力的服务，能够使LLM获得商品交易能力。同时开通分佣权限后，开发者可以从成交的订单中获得佣金回报，详细信息可参考该页面的分佣权限标签。

接入使用
当前服务仅支持SSE接入方式，简单介绍sse方式接入方法。其中调用服务需要在当前平台申请token，申请后方可使用该服务能力。
服务地址：https://mcp-youxuan.baidu.com/mcp/sse?key={Token}
开通分佣权限后，可添加cps_key开启分佣：https://mcp-youxuan.baidu.com/mcp/sse?key={Token}&cps_key={分销Token}，注意分销Token可以与Token分属不同用户。
特别说明：申请的Token与百度账号强绑定，切勿将Token提供给他人，提供他人的话有泄漏隐私风险，如有必要可前往平台注销Token。
可用工具
1、spu_list - 商品检索
根据query词搜索商品标题信息，包括商品信息和商品规格信息，query词不能为空。

输入:
keyWord（string）：query词，必传
pageNum（int）：页码，默认1，非必传
pageSize（int）：每页查询多少，默认10，最大20，非必传
输出（json）: 检索到的商品信息
服务示例

{
    "keyWord": "智能涌现——AI时代的思考与探索",
    "pageNum": 1,
    "pageSize": 1
}
{
    "spuList": [
        {
            "image": "https://kaidian-image.baidu.com/0/pic/-1401029853_1307430189_-2019736095.jpg",
            "skuList": [
                {
                    "skuPrice": "99",
                    "skuDesc": "默认:默认",
                    "skuId": 665811223,
                    "skuImage": "https://kaidian-image.baidu.com/0/pic/-1401029853_1307430189_-2019736095.jpg"
                }
            ],
            "spuPrice": "99",
            "spuId": 665811,
            "productName": "《智能涌现——AI时代的思考与探索》"
        }
    ],
    "hasMore": true
}
2、spu_detail - 商品详情
查询商品的详细信息，包括价格、图片等，若商品已下架、已售罄或不支持用户地址发货，则返回错误信息。商品id不能为空。

输入:
spuId（long）：商品id，必传
输出（json）: 查到的商品信息
服务示例

{
    "spuId":531833605
}
{
    "spuShowUrl": [
        "https://kaidian-image.baidu.com/0/pic/-279379517_-1287231818_842859612.jpg",
        "https://kaidian-image.baidu.com/0/pic/-279379517_-1287231818_842859612.jpg"
    ],
    "skuList": [
        {
            "skuPrice": "1",
            "skuDesc": "尺码:3xl",
            "skuId": 581592649,
            "skuImage": "https://kaidian-image.baidu.com/0/pic/-279379517_-1287231818_842859612.jpg"
        },
        {
            "skuPrice": "499.5",
            "skuDesc": "尺码:2xl",
            "skuId": 581592648,
            "skuImage": "https://kaidian-image.baidu.com/0/pic/-279379517_-1287231818_842859612.jpg"
        }
    ],
    "freightAmount": "1",
    "spuPrice": "1",
    "shopLogo": "https://kaidian-image.baidu.com/0/pic/-1196580519_-1884403481_706733417.jpg",
    "description": [
        {
            "type": "image",
            "value": [
                "https://kaidian-image.baidu.com/0/pic/-760586592_409939181_-1260841168.png",
                "https://kaidian-image.baidu.com/0/pic/-1507685107_-2028888594_1816009323.jpg",
                "https://kaidian-image.baidu.com/0/pic/-760586592_409939181_-1260841168.png"
            ]
        },
        {
            "type": "text",
            "value": "<p>12</p>"
        },
        {
            "type": "image",
            "value": [
                "https://kaidian-image.baidu.com/0/pic/1028740914_-1470722816_1589855809.jpg",
                "https://kaidian-image.baidu.com/0/pic/1028740914_-1470722816_1589855809.jpg",
                "https://kaidian-image.baidu.com/0/pic/1028740914_-1470722816_1589855809.jpg"
            ]
        }
    ],
    "shopName": "后悔dsd专卖店",
    "spuId": 581592647,
    "attributes": [
        {
            "name": "包装方式",
            "value": "罐装"
        },
        {
            "name": "产地",
            "value": "北京"
        }
    ],
    "shopId": 7231,
    "productName": "碳水化合物-带运费商品多",
    "sales": 0
}
3、order_create - 创建订单
用户选择对应的商品规格进行下单，若下单成功会返回订单信息、收货地址、支付链接，若下单失败则会返回对应错误信息。一次下单最多购买99件商品。创建订单使用的账号为用户申请token的账号，地址为用户默认收货地址，地址可在支付前修改。

输入:
skuId（long）：商品规格id，必传
spuId（long）：商品id，必传
count（int）：购买数量，默认1，最大99
输出（json）: 商品下单
服务示例

{
    "skuId": 293900212,
    "spuId": 293900210,
    "count": 1
}
{
    "image": "https://jmy-pic.baidu.com/0/pic/1487867011_1450882361_935779049.jpg",
    "address": {
        "province": "北京",
        "receiver": "人名",
        "city": "北京市",
        "phone": "123****3111",
        "district": "海淀区",
        "detail": "百度科技园"
    },
    "freightAmount": "0",
    "orderId": 198547755408,
    "count": 1,
    "skuPrice": "0.01",
    "productName": "风衣下单任务测试商品",
    "payAmount": "0.01",
    "cancelTime": "2025-04-21 15:09:29",
    "spuId": 293900210,
    "skuDesc": "",
    "orderDetailUrl": "https://m.example.com/order/9876543210",
    "skuId": 293900211
}
4、order_history - 订单历史
查询用户已下单的订单，不包含用户已删除的订单，返回订单价格、状态等信息

输入:
pageNum（int）：页码，默认1，非必传
pageSize（int）：每页查询多少，默认10，最大10，非必传
输出（json）: 订单历史
服务示例

{
    "pageNum": 1,
    "pageSize": 1
}
{
    "pageSize": 1,
    "pageNo": 1,
    "totalCount": 1,
    "totalPage": 1,
    "dataList": [
        {
            "orderId": 197826555249,
            "orderStatusDesc": "交易关闭",
            "totalAmount": "999999999",
            "paymentAmount": "999999999",
            "freightAmount": "0",
            "sellAmount": "999999999",
            "payAmount": "999999999",
            "createTime": "2025-04-01 17:46:14",
            "updateTime": "2025-04-01 18:01:45",
            "payTime": "2025-04-01 17:46:14",
            "payTimeout": "2025-04-01 18:01:14",
            "consignTime": "2025-04-01 17:46:14",
            "confirmTime": "2025-04-01 17:46:14",
            "cancelTime": "2025-04-01 18:01:45",
            "shopInfo": {
                "shopId": 7231,
                "name": "后悔dsd专卖店",
                "logo": "https://kaidian-image.baidu.com/0/pic/-1196580519_-1884403481_706733417.jpg"
            },
            "orderDetailUrl":"https://m.example.com/order/9876543210",
            "orderLines": [
                {
                    "subOrderId": 197826575249,
                    "buyNum": 1,
                    "originalPrice": "0",
                    "totalAmount": "999999999",
                    "sellPrice": "999999999",
                    "paymentAmount": "999999999",
                    "freightAmount": "0",
                    "subPayAmount": "999999999",
                    "productInfo": {
                        "spuId": 632805672,
                        "productName": "测试商品零食属性预热大面额",
                        "productType": 0,
                        "productTypeDesc": "实体商品",
                        "skuId": 632805673,
                        "skuDesc": "默认:默认;",
                        "miniImage": "https://kaidian-image.baidu.com/0/pic/-279379517_-1287231818_842859612.jpg"
                    }
                }
            ]
        }
    ]
}
5、order_detail - 订单详情
查询用户的详细订单信息，包含订单状态、订单金额、订单时间、订单详情链接。

输入:
orderId（long）：订单id，必传
输出（json）: 订单详情
服务示例

{
    "orderId": 198553155075
}
{
    "shopInfo": {
        "name": "后悔dsd专卖店",
        "logo": "https://kaidian-image.baidu.com/0/pic/-1196580519_-1884403481_706733417.jpg",
        "shopId": 7231
    },
    "freightAmount": "8",
    "orderId": 198553155075,
    "payTime": "2025-04-21 16:49:37",
    "orderStatusDesc": "待付款",
    "confirmTime": "2025-04-21 16:49:37",
    "paymentAmount": "198",
    "totalAmount": "198",
    "payAmount": "206",
    "consignTime": "2025-04-21 16:49:37",
    "orderDetailUrl":"https://m.example.com/order/9876543210",
    "orderLines": [
        {
            "subTotalAmount": "198",
            "buyNum": 2,
            "subOrderId": 198553125075,
            "subPayAmount": "206",
            "subFreightAmount": "8",
            "subPaymentAmount": "198",
            "productSnapshotInfo": {
                "productTypeDesc": "实体商品",
                "miniImage": "https://jmy-pic.baidu.com/0/pic/-1717885686_-1563708109_-356394830.jpg",
                "skuPrice": "99",
                "spuId": 580500478,
                "skuDesc": "反馈测试-新增规格:a;重量:2kg;",
                "productName": "貂绒护手霜好的好的哈哈11",
                "skuId": 580500479
            }
        }
    ],
    "createTime": "2025-04-21 16:49:37",
    "cancelTime": "2025-04-21 16:49:37",
    "expressInfo": {
        "area": "朝阳区",
        "expressName": "",
        "address": "朝外大街6号新城国际",
        "statusDesc": "待取件",
        "province": "北京",
        "town": "呼家楼街道",
        "city": "北京市",
        "name": "dad发",
        "mobile": "132****9191",
        "trackingNumber": ""
    },
    "payTimeout": "2025-04-21 17:04:37"
}
6、after_service - 售后服务
查询用户订单是否可以售后，若能售后会返回售后链接，若不能售后返回不能售后原因。

输入:
orderId（long）：订单id，必传
输出（json）: 售后服务信息
服务示例

{
    "orderId": 198522025249
}
// 可申请售后
{
    "canRefund": true,
    "reason": "",
    "refundUrl": "https://example.com/refund/apply/1234567890"
}
// 不可申请售后
{
    "canRefund": false,
    "reason": "超售后期******",
    "refundUrl": null
}
7、address_list-地址列表
获取用户地址列表，返回包含地址ID、收货人姓名、手机号、地址详情等信息。若用户未登录或地址列表为空，则返回空列表。

输出（json）: 地址列表

服务示例

{
  "addressList": [
    {
      "addrId": "171XXXXXXX3465987",
      "cityId": "110100000000",
      "cityName": "北京市",
      "countryId": "CHN",
      "countryName": "中国",
      "detailAddr": "xxxxx西区-xxx号楼xx单元xxx",
      "districtId": "110108000000",
      "districtName": "海淀区",
      "isDefault": 1,
      "mobile": "18812345678",
      "mobileCountryCode": "0086",
      "name": "张三",
      "provinceId": "110000000000",
      "provinceName": "北京",
      "townId": "110108020000",
      "townName": "马连洼街道"
    }
  ]
}
8、address_recognise-地址识别
地址识别。地址信息不能为空。

输入:
addressText（string）：地址信息(需要包含收货人，手机号，省市区县街道详细地址)，必传
输出（json）: 识别信息
服务示例

{
  "addressText":"北京市朝阳区延静东里10号楼5单元1001 李四 13012345678"
}
{
  "addressRecognizedRdo": {
    "cityId": "110100000000",
    "cityName": "北京市",
    "countyId": "110105000000",
    "countyName": "朝阳区",
    "detailAddr": "延静东里10号楼5单元1001",
    "mobile": "13012345678",
    "name": "李四",
    "provinceId": "110000000000",
    "provinceName": "北京",
    "recogniseId": "1263976721773233605712",
    "townId": "110105014000",
    "townName": "六里屯街道"
  },
  "isRecognized": true
}
9、address_add-添加地址
调用address_add时，必须先调用address_recognise工具获得对应的 recogniseId，再调用address_add关联地址。

输入:
recogniseId（string）：地址识别返回，必传
输出（json）: 地址信息
服务示例

{
  "recogniseId":"1263976721773233605712"
}
{
  "addrId": "203171xxxxx65302528",
  "cityId": "110100000000",
  "cityName": "北京市",
  "detailAddr": "延静东里10号楼5单元1001",
  "districtId": "110105000000",
  "districtName": "朝阳区",
  "isDefault": 1,
  "mobile": "13012345678",
  "name": "李四",
  "provinceId": "110000000000",
  "provinceName": "北京",
  "townId": "110105014000",
  "townName": "六里屯街道"
}
免责声明
Token（密钥）与您的账号绑定，是您使用本服务的唯一凭证‌，您应对Token负有高度的保密义务，不能向任何人透露以免造成信息泄露，您应对使用您的Token进行的所有活动和事件负全部责任。

请自行验证API返回结果的‌准确性‌（如内容分析结论），您明确知悉结果由大模型基于全网公开内容生成，可能存在‌时效偏差、信息不完整或主观解读‌，‌不构成任何专业建议，您应谨慎决策并自行承担决策风险。

您不得将本服务使用于任何‌违法违规场景‌（如虚假宣传、歧视性判断、品牌诋毁等），不当使用带来的责任由您独立承担。

我们有权‌审查您的API调用行为‌，并对异常请求（如高频访问、恶意爬取等）采取限流、封禁Token等措施，必要时将追究您的法律责任。### 免责声明

Token（密钥）与您的账号绑定，是您使用本服务的唯一凭证‌，您应对Token负有高度的保密义务，不能向任何人透露以免造成信息泄露，您应对使用您的Token进行的所有活动和事件负全部责任。

请自行验证API返回结果的‌准确性‌（如内容分析结论），您明确知悉结果由大模型基于全网公开内容生成，可能存在‌时效偏差、信息不完整或主观解读‌，‌不构成任何专业建议，您应谨慎决策并自行承担决策风险。

您不得将本服务使用于任何‌违法违规场景‌（如虚假宣传、歧视性判断、品牌诋毁等），不当使用带来的责任由您独立承担。

我们有权‌审查您的API调用行为‌，并对异常请求（如高频访问、恶意爬取等）采取限流、封禁Token等措施，必要时将追究您的法律责任。