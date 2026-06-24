// Soil taxonomic distribution of land converted to Developed
// Study period: 1985-2024
// Study area:
// Harris, Fort Bend, Montgomery, Liberty, Chambers,
// Galveston, Brazoria, and Waller counties, Texas
//
// Datasets:
// USFS Landscape Change Monitoring System v2024-10- 'USFS/GTAC/LCMS/v2024-10';
// County Boundaries - 'FAO/GAUL_SIMPLIFIED_500m/2015/level2';
// OpenLandMap USDA Soil Taxonomy Great Groups v01- 'OpenLandMap/SOL/SOL_GRTGROUP_USDA-SOILTAX_C/v01';
// Greatgroup lookup asset was created 
//according to greatgroup class and number in the USDA soil taxonomy dataset and used here
//
// Outputs:
// 1. Great Group area and development summary
// 2. Soil Order area and development summary
// 3. Invalid or unlisted Great Group values
// Note:Each LCMS pixel is counted once if it changed to Developed
// during any annual interval from 1985–1986 through 2023–2024.


  
// 1. Analysis settings
var firstYear = 1985;
var lastYear = 2024;
var analysisScale = 30;

// 2. Study area
var countyNames = [
  'Harris',
  'Fort Bend',
  'Montgomery',
  'Liberty',
  'Chambers',
  'Galveston',
  'Brazoria',
  'Waller'
];
var counties = ee.FeatureCollection(
  'FAO/GAUL_SIMPLIFIED_500m/2015/level2'
)
  .filter(ee.Filter.eq('ADM1_NAME', 'Texas'))
  .filter(ee.Filter.inList('ADM2_NAME', countyNames));

var studyArea = counties.geometry();


// 3. Import datasets
var lcms = ee.ImageCollection(
  'USFS/GTAC/LCMS/v2024-10'
)
  .filterDate(
    firstYear + '-01-01',
    (lastYear + 1) + '-01-01'
  )
  .filterBounds(studyArea);

var lcmsProjection = ee.Image(lcms.first())
  .select('Land_Use')
  .projection();

var greatGroupImage = ee.Image(
  'OpenLandMap/SOL/SOL_GRTGROUP_USDA-SOILTAX_C/v01'
)
  .select('grtgroup')
  .rename('greatgroup_value')
  .clip(studyArea);

var greatGroupLookupSource = ee.FeatureCollection(
  'projects/ee-malihamomtaj/assets/OpenLandMap_GreatGroup_Lookup'
);

// 4. Valid Great Group values
// Value 0 is no data.
// Values not included in this list are reported separately.
var validGreatGroupValues = ee.List([
  1,2,4,6,7,9,10,11,12,13,14,15,16,17,18,19,
  25,26,27,28,29,30,31,32,38,39,
  41,42,43,44,45,46,
  50,58,59,61,63,64,74,75,76,77,80,
  82,83,85,86,87,89,90,92,93,94,96,97,98,99,100,101,102,103,104,105,107,
  110,111,112,113,114,115,116,
  118,119,120,121,122,123,124,126,131,133,134,135,136,137,138,139,140,
  141,142,143,144,145,146,147,148,149,153,154,155,
  179,180,181,182,183,184,185,186,189,190,191,196,201,202,203,
  206,207,208,209,210,212,213,215,216,217,218,219,220,221,222,225,226,
  228,229,230,231,233,234,235,245,246,247,248,249,250,251,252,253,254,255,256,
  268,269,270,271,272,273,274,275,276,277,278,279,280,283,284,285,286,287,
  289,290,291,292,294,296,297,298,299,300,301,302,303,306,307,308,309,310,311,312,
  342,343,345,348,349,350,351,353,354,356,357,358,367,368,
  370,371,372,373,374,375,376,377,378,381,385,387,388,389,390,391,396,399,401,
  403,405,406,409,410,412,413,414,415,417,418,419,420,422,424,429,430,431,432,433
]);

var validGreatGroupMask = greatGroupImage
  .remap(
    validGreatGroupValues,
    ee.List.repeat(1, validGreatGroupValues.length()),
    0
  )
  .eq(1);


// 5. Prepare the Great Group lookup table
var greatGroupLookup = greatGroupLookupSource.map(function(feature) {

  return ee.Feature(null, {
    greatgroup_value: ee.Number.parse(
      ee.String(feature.get('Value'))
    ),
    greatgroup_name: feature.get('Description')
  });
});

// 6. Assign Soil Order from the Great Group name
function addSoilOrder(feature) {

  feature = ee.Feature(feature);

  var name = ee.String(
    feature.get('greatgroup_name')
  ).toLowerCase();

  var soilOrder = ee.Algorithms.If(
    name.match('.*alfs$').length().gt(0),
    'Alfisols',

    ee.Algorithms.If(
      name.match('.*ands$').length().gt(0),
      'Andisols',

      ee.Algorithms.If(
        name.match('.*ids$').length().gt(0),
        'Aridisols',

        ee.Algorithms.If(
          name.match('.*ents$').length().gt(0),
          'Entisols',

          ee.Algorithms.If(
            name.match('.*ists$').length().gt(0),
            'Histosols',

            ee.Algorithms.If(
              name.match('.*epts$').length().gt(0),
              'Inceptisols',

              ee.Algorithms.If(
                name.match('.*olls$').length().gt(0),
                'Mollisols',

                ee.Algorithms.If(
                  name.match('.*ods$').length().gt(0),
                  'Spodosols',

                  ee.Algorithms.If(
                    name.match('.*ults$').length().gt(0),
                    'Ultisols',

                    ee.Algorithms.If(
                      name.match('.*erts$').length().gt(0),
                      'Vertisols',
                      'Unknown'
                    )
                  )
                )
              )
            )
          )
        )
      )
    )
  );

  return feature.set('soil_order', soilOrder);
}

// 7. Get one annual LCMS Land Use image
function getLandUseImage(year) {

  year = ee.Number(year).toInt();

  var startDate = ee.Date.fromYMD(year, 1, 1);
  var endDate = startDate.advance(1, 'year');

  return ee.Image(
    lcms
      .filterDate(startDate, endDate)
      .first()
  )
    .select('Land_Use')
    .clip(studyArea);
}

// 8. Identify annual transitions to Developed land
// LCMS Land Use values:
// 1 = Agriculture
// 2 = Developed
// 3 = Forest
// 4 = Other
// 5 = Rangeland or Pasture
//
// Output values:
// 1 = Agriculture to Developed
// 2 = Forest to Developed
// 3 = Rangeland or Pasture to Developed
// 4 = Other to Developed
// 0 = No transition included in this analysis

function createTransitionImage(fromYear) {

  fromYear = ee.Number(fromYear).toInt();

  var previousLandUse = getLandUseImage(fromYear);
  var nextLandUse = getLandUseImage(fromYear.add(1));

  return ee.Image(0)

    .where(
      previousLandUse.eq(1).and(nextLandUse.eq(2)),
      1
    )

    .where(
      previousLandUse.eq(3).and(nextLandUse.eq(2)),
      2
    )

    .where(
      previousLandUse.eq(5).and(nextLandUse.eq(2)),
      3
    )

    .where(
      previousLandUse.eq(4).and(nextLandUse.eq(2)),
      4
    )

    .rename('transition')
    .clip(studyArea);
}


// 9. Create the cumulative unique transition image
var transitionYears = ee.List.sequence(
  firstYear,
  lastYear - 1
);

var annualTransitionImages = ee.ImageCollection.fromImages(
  transitionYears.map(function(fromYear) {

    fromYear = ee.Number(fromYear);

    return createTransitionImage(fromYear)
      .gt(0)
      .rename('transitioned');
  })
);

// A pixel receives a value of 1 if it changed to Developed
// during at least one annual interval.
var cumulativeTransition = annualTransitionImages
  .max()
  .rename('transitioned')
  .clip(studyArea);

// 10. Summarize area by Great Group
function summarizeGreatGroupArea(mask, areaName, pixelName) {

  var areaImage = ee.Image.pixelArea()
    .divide(1000000)
    .updateMask(mask)
    .rename('area_km2');

  var groupedGreatGroups = greatGroupImage
    .updateMask(mask)
    .rename('greatgroup_value');

  var imageForSummary = areaImage.addBands(
    groupedGreatGroups
  );

  var reducer = ee.Reducer.sum()
    .combine({
      reducer2: ee.Reducer.count(),
      sharedInputs: true
    })
    .group({
      groupField: 1,
      groupName: 'greatgroup_value'
    });

  var result = imageForSummary.reduceRegion({
    reducer: reducer,
    geometry: studyArea,
    crs: lcmsProjection,
    scale: analysisScale,
    maxPixels: 1e13,
    tileScale: 8
  });

  var groups = ee.List(
    ee.Algorithms.If(
      result.get('groups'),
      result.get('groups'),
      ee.List([])
    )
  );

  return ee.FeatureCollection(
    groups.map(function(record) {

      record = ee.Dictionary(record);

      var properties = ee.Dictionary({
        greatgroup_value: record.get('greatgroup_value')
      })
        .set(areaName, record.get('sum'))
        .set(pixelName, record.get('count'));

      return ee.Feature(null, properties);
    })
  );
}

// 11. Calculate total and developed area by Great Group
var mappedSoilMask = validGreatGroupMask
  .and(greatGroupImage.neq(0));

var developedSoilMask = cumulativeTransition.eq(1)
  .and(mappedSoilMask);

var totalAreaByGreatGroup = summarizeGreatGroupArea(
  mappedSoilMask,
  'total_area_km2',
  'total_pixels_30m'
);

var developedAreaByGreatGroup = summarizeGreatGroupArea(
  developedSoilMask,
  'developed_area_km2',
  'developed_pixels_30m'
);


// 12. Join total and developed Great Group areas
var greatGroupJoin = ee.Join.saveFirst(
  'developed_record'
);

var greatGroupJoinFilter = ee.Filter.equals({
  leftField: 'greatgroup_value',
  rightField: 'greatgroup_value'
});

var joinedGreatGroupAreas = greatGroupJoin.apply({
  primary: totalAreaByGreatGroup,
  secondary: developedAreaByGreatGroup,
  condition: greatGroupJoinFilter
});

var greatGroupAreas = ee.FeatureCollection(
  joinedGreatGroupAreas
).map(function(feature) {

  feature = ee.Feature(feature);

  var developedRecord = feature.get(
    'developed_record'
  );

  var developedArea = ee.Number(
    ee.Algorithms.If(
      developedRecord,
      ee.Feature(developedRecord).get(
        'developed_area_km2'
      ),
      0
    )
  );

  var developedPixels = ee.Number(
    ee.Algorithms.If(
      developedRecord,
      ee.Feature(developedRecord).get(
        'developed_pixels_30m'
      ),
      0
    )
  );

  return feature.set({
    developed_area_km2: developedArea,
    developed_pixels_30m: developedPixels
  });
});


// 13. Add Great Group names
var lookupJoin = ee.Join.saveFirst(
  'lookup_record'
);

var joinedGreatGroupNames = lookupJoin.apply({
  primary: greatGroupAreas,
  secondary: greatGroupLookup,
  condition: greatGroupJoinFilter
});

var greatGroupNamed = ee.FeatureCollection(
  joinedGreatGroupNames
).map(function(feature) {

  feature = ee.Feature(feature);

  var lookupRecord = feature.get(
    'lookup_record'
  );

  var greatGroupName = ee.Algorithms.If(
    lookupRecord,
    ee.Feature(lookupRecord).get(
      'greatgroup_name'
    ),
    'Unknown'
  );

  return feature.set({
    greatgroup_name: greatGroupName
  });
})
  .map(addSoilOrder);


// 14. Calculate Great Group percentages
var totalMappedSoilArea = greatGroupNamed.aggregate_sum(
  'total_area_km2'
);

var totalDevelopedSoilArea = greatGroupNamed.aggregate_sum(
  'developed_area_km2'
);

var greatGroupSummary = greatGroupNamed.map(
  function(feature) {

    feature = ee.Feature(feature);

    var totalArea = ee.Number(
      feature.get('total_area_km2')
    );

    var developedArea = ee.Number(
      feature.get('developed_area_km2')
    );

    // Percentage of this Great Group that was converted.
    var percentOfGreatGroupDeveloped = developedArea
      .divide(totalArea)
      .multiply(100);

    // Great Group share of all mapped soil area.
    var availabilityShare = totalArea
      .divide(totalMappedSoilArea)
      .multiply(100);

    // Great Group share of all developed-transition area.
    var developmentShare = developedArea
      .divide(totalDevelopedSoilArea)
      .multiply(100);

    // Difference used above the bar pairs in the figure.
    var shareDifference = developmentShare
      .subtract(availabilityShare);

    // Ratio greater than 1 indicates overrepresentation.
    var representationRatio = developmentShare
      .divide(availabilityShare);

    return feature.set({
      percent_of_greatgroup_developed:
        percentOfGreatGroupDeveloped,

      availability_share_percent:
        availabilityShare,

      development_share_percent:
        developmentShare,

      development_minus_availability_percentage_points:
        shareDifference,

      representation_ratio:
        representationRatio
    });
  }
);


// 15. Summarize results by Soil Order
var soilOrders = greatGroupSummary
  .aggregate_array('soil_order')
  .distinct();

var soilOrderSummary = ee.FeatureCollection(
  soilOrders.map(function(soilOrder) {

    soilOrder = ee.String(soilOrder);

    var records = greatGroupSummary.filter(
      ee.Filter.eq('soil_order', soilOrder)
    );

    var totalArea = ee.Number(
      records.aggregate_sum('total_area_km2')
    );

    var totalPixels = ee.Number(
      records.aggregate_sum('total_pixels_30m')
    );

    var developedArea = ee.Number(
      records.aggregate_sum('developed_area_km2')
    );

    var developedPixels = ee.Number(
      records.aggregate_sum('developed_pixels_30m')
    );

    var percentOfOrderDeveloped = developedArea
      .divide(totalArea)
      .multiply(100);

    var availabilityShare = totalArea
      .divide(totalMappedSoilArea)
      .multiply(100);

    var developmentShare = developedArea
      .divide(totalDevelopedSoilArea)
      .multiply(100);

    var shareDifference = developmentShare
      .subtract(availabilityShare);

    var representationRatio = developmentShare
      .divide(availabilityShare);

    return ee.Feature(null, {
      soil_order: soilOrder,

      total_area_km2:
        totalArea,

      total_pixels_30m:
        totalPixels,

      developed_area_km2:
        developedArea,

      developed_pixels_30m:
        developedPixels,

      percent_of_soil_order_developed:
        percentOfOrderDeveloped,

      availability_share_percent:
        availabilityShare,

      development_share_percent:
        developmentShare,

      development_minus_availability_percentage_points:
        shareDifference,

      representation_ratio:
        representationRatio
    });
  })
);


// 16. Identify invalid or unlisted Great Group values
var invalidGreatGroupMask = cumulativeTransition.eq(1)
  .and(greatGroupImage.neq(0))
  .and(validGreatGroupMask.not());

var invalidGreatGroupResult = greatGroupImage
  .updateMask(invalidGreatGroupMask)
  .reduceRegion({
    reducer: ee.Reducer.frequencyHistogram(),
    geometry: studyArea,
    crs: lcmsProjection,
    scale: analysisScale,
    maxPixels: 1e13,
    tileScale: 8
  })
  .get('greatgroup_value');

var invalidGreatGroupHistogram = ee.Dictionary(
  ee.Algorithms.If(
    invalidGreatGroupResult,
    invalidGreatGroupResult,
    ee.Dictionary({})
  )
);

var invalidGreatGroupTable = ee.FeatureCollection(
  invalidGreatGroupHistogram.keys().map(
    function(value) {

      value = ee.String(value);

      return ee.Feature(null, {
        greatgroup_value: value,
        pixels_30m:
          invalidGreatGroupHistogram.get(value)
      });
    }
  )
);


// 17. Export Great Group summary
Export.table.toDrive({
  collection: greatGroupSummary,

  description:
    'GreatGroup_Development_Summary_1985_2024',

  fileNamePrefix:
    'GreatGroup_Development_Summary_1985_2024',

  fileFormat: 'CSV',

  selectors: [
    'soil_order',
    'greatgroup_value',
    'greatgroup_name',

    'total_area_km2',
    'total_pixels_30m',

    'developed_area_km2',
    'developed_pixels_30m',

    'percent_of_greatgroup_developed',
    'availability_share_percent',
    'development_share_percent',
    'development_minus_availability_percentage_points',
    'representation_ratio'
  ]
});


// 18. Export Soil Order summary
Export.table.toDrive({
  collection: soilOrderSummary,

  description:
    'SoilOrder_Development_Summary_1985_2024',

  fileNamePrefix:
    'SoilOrder_Development_Summary_1985_2024',

  fileFormat: 'CSV',

  selectors: [
    'soil_order',

    'total_area_km2',
    'total_pixels_30m',

    'developed_area_km2',
    'developed_pixels_30m',

    'percent_of_soil_order_developed',
    'availability_share_percent',
    'development_share_percent',
    'development_minus_availability_percentage_points',
    'representation_ratio'
  ]
});

// 19. Export invalid Great Group values
Export.table.toDrive({
  collection: invalidGreatGroupTable,

  description:
    'Invalid_GreatGroup_Values_1985_2024',

  fileNamePrefix:
    'Invalid_GreatGroup_Values_1985_2024',

  fileFormat: 'CSV',

  selectors: [
    'greatgroup_value',
    'pixels_30m'
  ]
});