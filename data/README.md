### **Data**

This folder contains the input files used to create the Google Earth Engine assets required by the analysis scripts.

#### gSSURGO\_Map\_unit\_polygon.zip

This ZIP archive contains the gSSURGO map-unit polygon shapefile used in the analysis.

Source: USDA Natural Resources Conservation Service Gridded Soil Survey Geographic Database (gSSURGO)

Feature class used: 'MUPOLYGON'

Study area:

* Harris County
* Fort Bend County
* Montgomery County
* Liberty County
* Chambers County
* Galveston County
* Brazoria County
* Waller County

Attributes retained for analysis:

* 'AREASYMBOL'
* 'MUKEY'
* 'MUSYM'
* 'MUNAME'
* 'TAXORDER'

#### NCSS\_pedon\_with\_sampling\_year\_pb.zip

This ZIP archive contains the NCSS pedon point shapefile used in the analysis.

The dataset includes historical pedon locations and the original sampling year associated with each pedon.

Source: USDA Natural Resources Conservation Service National Cooperative Soil Survey Soil Characterization Database.

#### OpenLandMap\_GreatGroup\_Lookup.csv

This table links numeric OpenLandMap Great Group raster values to USDA Great Group names.

Required columns:

* 'Value'
* 'Description'

#### Uploading the files to Google Earth Engine

1. Open the Google Earth Engine Code Editor.
2. Open the **Assets** tab.
3. Select **New** then **Table upload**.
4. Upload the required ZIP or CSV file.
5. Wait for ingestion to finish.
6. **Refresh** the asset tab
7. Copy the new Earth Engine asset ID.
8. Replace the corresponding asset path in the JavaScript script.

